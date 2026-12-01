import type { TmdbTitleWatchProvidersByRegion } from "./tmdbTitleWatchProviders"

export type MatchedWatchProvider = {
	provider_id: number
	provider_name: string
	logo_path: string | null
}

export type MatchUserWatchProvidersResult = {
	available: boolean
	matches: MatchedWatchProvider[]
	hasRegionData: boolean
}

export function matchUserWatchProviders(options: {
	region: string
	providerIds: number[]
	results: Record<string, TmdbTitleWatchProvidersByRegion>
}): MatchUserWatchProvidersResult {
	const { region, providerIds, results } = options
	if (!providerIds.length) {
		return { available: false, matches: [], hasRegionData: false }
	}
	const regionData = results[region]
	if (!regionData) {
		return { available: false, matches: [], hasRegionData: false }
	}
	const flatrate = regionData.flatrate ?? []
	const wanted = new Set(providerIds)
	const priorityById = new Map(
		flatrate.map((entry) => [entry.provider_id, entry.display_priority ?? 9999]),
	)
	const matches = flatrate
		.filter((entry) => wanted.has(entry.provider_id))
		.map((entry) => ({
			provider_id: entry.provider_id,
			provider_name: entry.provider_name,
			logo_path: entry.logo_path,
		}))
		.sort(
			(left, right) =>
				(priorityById.get(left.provider_id) ?? 9999) - (priorityById.get(right.provider_id) ?? 9999),
		)

	return {
		available: matches.length > 0,
		matches,
		hasRegionData: true,
	}
}