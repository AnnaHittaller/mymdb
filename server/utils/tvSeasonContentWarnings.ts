import { DTD_CACHE_MAX_AGE_DAYS } from "~/constants/dtd"
import { buildSeasonFromRatings } from "~/domain/content-warnings/seasonFromRatings"
import type { ContentWarningsTvSeasonResponse } from "~/types/contentWarnings"
import { fetchDtdItemRatings, fetchDtdTopicsCatalog } from "./dtdClient"
import {
	resolveDtdItemIdsForTitle,
	tmdbTitleAndReleaseYear,
} from "./dtdResolveItems"

function emptyTvSeasonResponse(
	partial: Partial<ContentWarningsTvSeasonResponse> = {},
): ContentWarningsTvSeasonResponse {
	return {
		foundInDtd: false,
		dtdItemId: null,
		season: null,
		episodes: [],
		seasonUnspecified: [],
		seriesUnspecified: [],
		asOf: new Date().toISOString(),
		cacheMaxAgeDays: DTD_CACHE_MAX_AGE_DAYS,
		...partial,
	}
}

async function resolveTvDtdItemId(tmdbId: string): Promise<number | null> {
	const { title, releaseYear } = await tmdbTitleAndReleaseYear("tv", tmdbId)
	try {
		const resolved = await resolveDtdItemIdsForTitle("tv", tmdbId, title, releaseYear)
		if (resolved.primaryDtdItemId != null) return resolved.primaryDtdItemId
		return resolved.dtdItemIds[0] ?? null
	} catch {
		return null
	}
}

async function topicNameMap(topicIds: number[]): Promise<Map<number, string>> {
	const map = new Map<number, string>()
	try {
		const { topics } = await fetchDtdTopicsCatalog()
		for (const topic of topics) {
			if (topicIds.includes(topic.id)) {
				map.set(topic.id, topic.name)
			}
		}
	} catch {
		// labels fall back in domain layer
	}
	return map
}

export async function warmTvShowDtdRatings(
	tmdbId: string,
	topicIds: number[],
): Promise<ContentWarningsTvSeasonResponse> {
	if (topicIds.length === 0) {
		return emptyTvSeasonResponse({ warmed: true })
	}

	const dtdItemId = await resolveTvDtdItemId(tmdbId)
	if (dtdItemId == null) {
		return emptyTvSeasonResponse({ warmed: true })
	}

	try {
		await fetchDtdItemRatings(dtdItemId)
	} catch {
		return emptyTvSeasonResponse({ dtdItemId, warmed: true })
	}

	return emptyTvSeasonResponse({
		foundInDtd: true,
		dtdItemId,
		warmed: true,
	})
}

export async function loadTvSeasonContentWarnings(
	tmdbId: string,
	season: number,
	topicIds: number[],
): Promise<ContentWarningsTvSeasonResponse> {
	if (topicIds.length === 0) {
		return emptyTvSeasonResponse({ season })
	}

	const dtdItemId = await resolveTvDtdItemId(tmdbId)
	if (dtdItemId == null) {
		return emptyTvSeasonResponse({ season })
	}

	let ratings: Awaited<ReturnType<typeof fetchDtdItemRatings>>
	try {
		ratings = await fetchDtdItemRatings(dtdItemId)
	} catch {
		return emptyTvSeasonResponse({ foundInDtd: true, dtdItemId, season })
	}

	const topicNames = await topicNameMap(topicIds)
	const wanted = new Set(topicIds)
	const grouped = buildSeasonFromRatings(ratings ?? [], season, wanted, topicNames)

	return emptyTvSeasonResponse({
		foundInDtd: true,
		dtdItemId,
		season,
		episodes: grouped.episodes,
		seasonUnspecified: grouped.seasonUnspecified,
		seriesUnspecified: grouped.seriesUnspecified,
	})
}