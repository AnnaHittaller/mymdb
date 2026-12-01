import { DTD_CACHE_MAX_AGE_DAYS } from "~/constants/dtd"
import type { ContentWarningsTvSeasonResponse } from "~/types/contentWarnings"
import {
	loadTvSeasonContentWarnings,
	warmTvShowDtdRatings,
} from "~/server/utils/tvSeasonContentWarnings"

function parseTitleId(value: unknown): string | undefined {
	const raw = String(value ?? "").trim()
	return /^\d+$/.test(raw) ? raw : undefined
}

function parseTopicIds(value: unknown): number[] {
	const raw = String(value ?? "").trim()
	if (!raw) return []
	return raw
		.split(",")
		.map((part) => Number.parseInt(part, 10))
		.filter((id) => Number.isFinite(id) && id > 0)
}

function parseSeason(value: unknown): number | undefined {
	const n = Number.parseInt(String(value ?? ""), 10)
	return Number.isFinite(n) && n > 0 ? n : undefined
}

function parseWarm(value: unknown): boolean {
	const raw = String(value ?? "").trim().toLowerCase()
	return raw === "1" || raw === "true"
}

export default defineEventHandler(async (event) => {
	const query = getQuery(event)
	const id = parseTitleId(query.id)
	const topicIds = parseTopicIds(query.topics)
	const warm = parseWarm(query.warm)
	const season = parseSeason(query.season)

	if (!id) {
		throw createError({
			statusCode: 400,
			message: "Valid id is required.",
		})
	}

	if (topicIds.length === 0) {
		return {
			foundInDtd: false,
			dtdItemId: null,
			season: season ?? null,
			episodes: [],
			seasonUnspecified: [],
			seriesUnspecified: [],
			asOf: new Date().toISOString(),
			cacheMaxAgeDays: DTD_CACHE_MAX_AGE_DAYS,
			warmed: warm || undefined,
		} satisfies ContentWarningsTvSeasonResponse
	}

	if (warm) {
		return await warmTvShowDtdRatings(id, topicIds)
	}

	if (season == null) {
		throw createError({
			statusCode: 400,
			message: "Valid season is required unless warm is set.",
		})
	}

	return await loadTvSeasonContentWarnings(id, season, topicIds)
})