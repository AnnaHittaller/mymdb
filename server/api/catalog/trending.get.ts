import { CACHE_DURATION } from "~/constants/movie";
import type { MediaType } from "~/types/catalog";
import type { TmdbMediaRow } from "~/server/utils/tmdbNormalize";
import { toTrendingItem } from "~/server/utils/tmdbNormalize";
import { catalogPageOrNull } from "~/utils/catalogPage";

function trendingMediaType(query: Record<string, unknown>): MediaType | null {
	const type = String(query.type ?? "")
	if (type === "movie" || type === "tv") return type
	return null
}

export default defineCachedEventHandler(async (event) => {
	const mediaType = trendingMediaType(getQuery(event))
	if (!mediaType) {
		throw createError({
			statusCode: 400,
			message: 'Query "type" must be movie or tv',
		})
	}
	try {
		const query = getQuery(event)
		const page = catalogPageOrNull(query.page)
		if (page == null) {
			throw createError({ statusCode: 400, message: "Page is out of range." })
		}
		const language = event.context.tmdbLanguage ?? resolveTmdbLanguage(event)
		const config = useRuntimeConfig()
		const headers = {
			accept: 'application/json',
			Authorization: `Bearer ${config.apiBearerToken}`,
		}
		const genreMapPromise = mediaType === "tv" ? getTvGenreNameMap(language) : getMovieGenreNameMap(language)
		const [response, genreNames] = await Promise.all([
			$fetch<{ results: TmdbMediaRow[] }>(
				`${config.apiBaseUrl}/trending/${mediaType}/week?language=${encodeURIComponent(language)}&page=${page}`,
				{ method: 'GET', headers },
			),
			genreMapPromise,
		])
		return response.results.map((item) => toTrendingItem(item, mediaType, genreNames))
	} catch {
		throw createError({
			statusCode: 404,
			message: `Couldn't fetch trending ${mediaType === "tv" ? "shows" : "movies"}.`,
		})
	}
}, {
	// TMDB trending/week; align TTL with other catalog caches
	maxAge: CACHE_DURATION / 1000,
	name: 'catalog-trending',
	getKey: (event) => {
		const query = getQuery(event)
		const type = String(query.type ?? "")
		const page = String(query.page ?? 1)
		const language = event.context.tmdbLanguage ?? resolveTmdbLanguage(event)
		return `${type}:${page}:${language}`
	},
})
