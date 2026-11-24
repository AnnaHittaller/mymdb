import { DTD_CACHE_MAX_AGE_SECONDS, dtdItemTypeForMedia } from "~/constants/dtd"
import type {
	DtdItemDetail,
	DtdItemSearchResult,
	DtdRating,
	DtdTopic,
	DtdTopicCategory,
	DtdTopicSuperCategory,
} from "~/types/dtd"
import type { MediaType } from "~/types/catalog"

const DTD_API_BASE = "https://www.doesthedogdie.com/api/v3"

function dtdHeaders(apiKey: string) {
	return {
		accept: "application/json",
		"X-API-KEY": apiKey,
	}
}

async function dtdFetch<T>(path: string): Promise<T> {
	const config = useRuntimeConfig()
	const apiKey = String(config.dtdApiKey ?? "").trim()
	if (!apiKey) {
		throw createError({ statusCode: 503, message: "DTD API key is not configured." })
	}
	try {
		return (await $fetch(`${DTD_API_BASE}${path}`, {
			method: "GET",
			headers: dtdHeaders(apiKey),
		})) as T
	} catch (error: unknown) {
		const status = (error as { statusCode?: number })?.statusCode
		if (status === 404) {
			throw createError({ statusCode: 404, message: "DTD resource not found." })
		}
		if (status === 429) {
			throw createError({ statusCode: 429, message: "DTD rate limit exceeded." })
		}
		throw error
	}
}

export const fetchDtdTopicsCatalog = defineCachedFunction(
	async () => {
		const [topics, categories, superCategories] = await Promise.all([
			dtdFetch<DtdTopic[]>("/topics"),
			dtdFetch<DtdTopicCategory[]>("/topiccategories"),
			dtdFetch<DtdTopicSuperCategory[]>("/topicsupercategories"),
		])
		return { topics, categories, superCategories }
	},
	{
		maxAge: DTD_CACHE_MAX_AGE_SECONDS,
		name: "dtd-topics-catalog",
		getKey: () => "v1",
	},
)

export type DtdTmdbLookup = {
	found: boolean
	dtdItemId: number | null
}

export const resolveDtdItemIdByTmdb = defineCachedFunction(
	async (media: MediaType, tmdbId: string): Promise<DtdTmdbLookup> => {
		const results = await dtdFetch<DtdItemSearchResult[]>(
			`/items?tmdb=${encodeURIComponent(tmdbId)}`,
		)
		const wantType = dtdItemTypeForMedia(media)
		const match = (results ?? []).find(
			(entry) => entry.tmdbId === Number(tmdbId) && entry.itemTypeName === wantType,
		)
		if (!match) {
			return { found: false, dtdItemId: null }
		}
		return { found: true, dtdItemId: match.id }
	},
	{
		maxAge: DTD_CACHE_MAX_AGE_SECONDS,
		name: "dtd-tmdb-lookup",
		getKey: (media: MediaType, tmdbId: string) => `${media}:${tmdbId}`,
	},
)

export const searchDtdItemsByQuery = defineCachedFunction(
	async (query: string) => {
		const trimmed = query.trim()
		if (!trimmed) return [] as DtdItemSearchResult[]
		return await dtdFetch<DtdItemSearchResult[]>(`/items?q=${encodeURIComponent(trimmed)}`)
	},
	{
		maxAge: DTD_CACHE_MAX_AGE_SECONDS,
		name: "dtd-item-search",
		getKey: (query: string) => query.trim(),
	},
)

export const fetchDtdItemDetail = defineCachedFunction(
	async (dtdItemId: number) => {
		return await dtdFetch<DtdItemDetail>(`/items/${dtdItemId}`)
	},
	{
		maxAge: DTD_CACHE_MAX_AGE_SECONDS,
		name: "dtd-item-detail",
		getKey: (dtdItemId: number) => String(dtdItemId),
	},
)

export const fetchDtdItemRatings = defineCachedFunction(
	async (dtdItemId: number) => {
		return await dtdFetch<DtdRating[]>(`/items/${dtdItemId}/ratings`)
	},
	{
		maxAge: DTD_CACHE_MAX_AGE_SECONDS,
		name: "dtd-item-ratings",
		getKey: (dtdItemId: number) => String(dtdItemId),
	},
)