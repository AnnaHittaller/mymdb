import {
	filterProviderIdsForMedia,
	flatrateWatchProviders,
} from "~/server/utils/tmdbWatchProviders"
import { matchUserWatchProviders } from "~/server/utils/matchUserWatchProviders"
import { parseMediaType } from "~/server/utils/tmdbNormalize"
import { fetchTmdbTitleWatchProviders } from "~/server/utils/tmdbTitleWatchProviders"

function parseIdList(value: unknown): number[] {
	const raw = String(value ?? "").trim()
	if (!raw) return []
	return raw
		.split(",")
		.map((part) => Number.parseInt(part, 10))
		.filter((id) => Number.isFinite(id) && id > 0)
}

function parseRegion(value: unknown): string | undefined {
	const raw = String(value ?? "").trim().toUpperCase()
	return /^[A-Z]{2}$/.test(raw) ? raw : undefined
}

function parseTitleId(value: unknown): string | undefined {
	const raw = String(value ?? "").trim()
	return /^\d+$/.test(raw) ? raw : undefined
}

export default defineEventHandler(async (event) => {
	const query = getQuery(event)
	const media = parseMediaType(String(query.media ?? ""))
	const id = parseTitleId(query.id)
	const region = parseRegion(query.region)
	const providerIds = parseIdList(query.providers)

	if (!media || !id || !region || !providerIds.length) {
		throw createError({
			statusCode: 400,
			message: "Valid media, id, region, and providers are required.",
		})
	}

	const mediaFlatrate = await flatrateWatchProviders(media, region)
	const scopedProviderIds = filterProviderIdsForMedia(providerIds, mediaFlatrate)
	if (!scopedProviderIds.length) {
		return {
			region,
			available: false,
			hasRegionData: true,
			matches: [],
		}
	}

	const payload = await fetchTmdbTitleWatchProviders(media, id)
	const { available, matches, hasRegionData } = matchUserWatchProviders({
		region,
		providerIds: scopedProviderIds,
		results: payload.results ?? {},
	})

	return {
		region,
		available,
		hasRegionData,
		matches,
	}
})