import type { MediaType } from "~/types/catalog"
import type { DtdItemSearchResult } from "~/types/dtd"
import { fetchTmdbMovie } from "./tmdbMovie"
import { fetchTmdbTv } from "./tmdbTv"
import { fetchDtdItemDetail, resolveDtdItemIdByTmdb, searchDtdItemsByQuery } from "./dtdClient"
import type { DtdTopicItemStat } from "~/types/dtd"
import { mergeTopicItemStats } from "~/domain/content-warnings/mergeTopicItemStats"

function itemTypeForMedia(media: MediaType): string {
	return media === "tv" ? "TV" : "Movie"
}

function yearFromDate(value: string | null | undefined): number | null {
	if (!value || value.length < 4) return null
	const year = Number.parseInt(value.slice(0, 4), 10)
	return Number.isFinite(year) ? year : null
}

export async function tmdbTitleAndReleaseYear(
	media: MediaType,
	tmdbId: string,
): Promise<{ title: string, releaseYear: number | null }> {
	try {
		if (media === "movie") {
			const movie = await fetchTmdbMovie(tmdbId, "en-US")
			return {
				title: movie.title.trim(),
				releaseYear: yearFromDate(movie.release_date),
			}
		}
		const show = await fetchTmdbTv(tmdbId, "en-US")
		return {
			title: show.name.trim(),
			releaseYear: yearFromDate(show.first_air_date),
		}
	} catch {
		return { title: "", releaseYear: null }
	}
}

function filterCandidates(
	results: DtdItemSearchResult[],
	media: MediaType,
	tmdbId: string,
	releaseYear: number | null,
): DtdItemSearchResult[] {
	const wantType = itemTypeForMedia(media)
	const numericTmdb = Number(tmdbId)
	return (results ?? []).filter((entry) => {
		if (entry.itemTypeName !== wantType) return false
		if (releaseYear != null && entry.releaseYear != null && entry.releaseYear !== releaseYear) {
			return false
		}
		// When the search is only by title, require a TMDB id match or matching year.
		if (entry.tmdbId != null && Number.isFinite(numericTmdb) && entry.tmdbId === numericTmdb) {
			return true
		}
		return releaseYear != null && entry.releaseYear === releaseYear
	})
}

export async function resolveDtdItemIdsForTitle(
	media: MediaType,
	tmdbId: string,
	title: string,
	releaseYear: number | null,
): Promise<{ primaryDtdItemId: number | null, dtdItemIds: number[] }> {
	const ids = new Set<number>()

	let primaryDtdItemId: number | null = null
	try {
		const lookup = await resolveDtdItemIdByTmdb(media, tmdbId)
		if (lookup.found && lookup.dtdItemId != null) {
			primaryDtdItemId = lookup.dtdItemId
			ids.add(lookup.dtdItemId)
		}
	} catch {
		// continue with name search
	}

	const trimmedTitle = title.trim()
	if (trimmedTitle) {
		const queries = releaseYear != null ? [trimmedTitle, `${trimmedTitle} ${releaseYear}`] : [trimmedTitle]
		for (const query of queries) {
			try {
				const results = await searchDtdItemsByQuery(query)
				for (const entry of filterCandidates(results, media, tmdbId, releaseYear)) {
					ids.add(entry.id)
				}
			} catch {
				// skip failed search
			}
		}
	}

	if (primaryDtdItemId == null && ids.size > 0) {
		primaryDtdItemId = [...ids][0] ?? null
	}

	return { primaryDtdItemId, dtdItemIds: [...ids] }
}

export async function fetchMergedTopicItemStats(dtdItemIds: number[]): Promise<DtdTopicItemStat[]> {
	const chunks: DtdTopicItemStat[][] = []
	for (const id of dtdItemIds) {
		try {
			const detail = await fetchDtdItemDetail(id)
			if (detail.topicItemStats?.length) {
				chunks.push(detail.topicItemStats)
			}
		} catch {
			// use other candidates
		}
	}
	return mergeTopicItemStats(chunks)
}