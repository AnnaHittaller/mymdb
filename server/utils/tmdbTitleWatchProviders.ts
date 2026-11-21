import { CACHE_DURATION } from "~/constants/movie"

export type TmdbTitleWatchProviderEntry = {
	provider_id: number
	provider_name: string
	logo_path: string | null
	display_priority?: number
}

export type TmdbTitleWatchProvidersByRegion = {
	link?: string
	flatrate?: TmdbTitleWatchProviderEntry[]
	rent?: TmdbTitleWatchProviderEntry[]
	buy?: TmdbTitleWatchProviderEntry[]
	free?: TmdbTitleWatchProviderEntry[]
	ads?: TmdbTitleWatchProviderEntry[]
}

export type TmdbTitleWatchProvidersResponse = {
	id: number
	results: Record<string, TmdbTitleWatchProvidersByRegion>
}

export const fetchTmdbTitleWatchProviders = defineCachedFunction(
	async (media: "movie" | "tv", id: string) => {
		const config = useRuntimeConfig()
		return await $fetch<TmdbTitleWatchProvidersResponse>(
			`${config.apiBaseUrl}/${media}/${id}/watch/providers`,
			{
				method: "GET",
				headers: {
					accept: "application/json",
					Authorization: `Bearer ${config.apiBearerToken}`,
				},
			},
		)
	},
	{
		maxAge: CACHE_DURATION / 1000,
		name: "tmdb-title-watch-providers",
		getKey: (media: "movie" | "tv", id: string) => `${media}:${id}`,
	},
)