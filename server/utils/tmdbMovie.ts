import { CACHE_DURATION } from '~/constants/movie'

export type TmdbMovieDetails = {
	id: number
	title: string
	release_date?: string | null
	vote_average?: number | null
	poster_path?: string | null
	genres?: { id: number, name: string }[]
}

export const fetchTmdbMovie = defineCachedFunction(
	async (id: string, language = "en-US") => {
		const config = useRuntimeConfig()
		return await $fetch<TmdbMovieDetails>(
			`${config.apiBaseUrl}/movie/${id}?append_to_response=credits,videos&language=${encodeURIComponent(language)}&page=1`,
			{
				method: 'GET',
				headers: {
					accept: 'application/json',
					Authorization: `Bearer ${config.apiBearerToken}`,
				},
			},
		)
	},
	{
		maxAge: CACHE_DURATION / 1000,
		name: 'tmdb-movie',
		getKey: (id: string, language = "en-US") => `${id}:${language}`,
	},
)
