import type { MediaType } from "~/types/catalog"

/** DTD API responses are cached for one week to stay within the free-tier monthly limit. */
export const DTD_CACHE_MAX_AGE_SECONDS = 7 * 24 * 60 * 60

export const DTD_CACHE_MAX_AGE_DAYS = 7

/** `itemTypeName` values returned by the DTD items API. */
export function dtdItemTypeForMedia(media: MediaType): string {
	return media === "tv" ? "TV Show" : "Movie"
}

export const DTD_ATTRIBUTION_URL = "https://www.doesthedogdie.com"
export const DTD_TRIGGERS_URL = "https://www.doesthedogdie.com/triggers"

export const MAX_TRIGGER_WARNING_TOPIC_PREFS = 50