import { dtdItemTypeForMedia } from "~/constants/dtd"
import type { MediaType } from "~/types/catalog"
import type { DtdItemSearchResult } from "~/types/dtd"

export function normalizeDtdTitle(value: string): string {
	return value.trim().toLowerCase().replace(/\s+/g, " ")
}

/** Title search hits are fuzzy — only keep rows that match TMDB id or exact title (+ optional year). */
export function filterDtdItemCandidates(
	results: DtdItemSearchResult[],
	media: MediaType,
	tmdbId: string,
	title: string,
	releaseYear: number | null,
): DtdItemSearchResult[] {
	const wantType = dtdItemTypeForMedia(media)
	const numericTmdb = Number(tmdbId)
	const normalizedTitle = normalizeDtdTitle(title)
	return (results ?? []).filter((entry) => {
		if (entry.itemTypeName !== wantType) return false
		if (
			entry.tmdbId != null
			&& Number.isFinite(numericTmdb)
			&& entry.tmdbId === numericTmdb
		) {
			return true
		}
		if (!normalizedTitle) return false
		if (normalizeDtdTitle(entry.name) !== normalizedTitle) return false
		if (releaseYear != null && entry.releaseYear != null && entry.releaseYear !== releaseYear) {
			return false
		}
		return true
	})
}