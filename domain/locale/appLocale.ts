export const APP_LOCALES = ["en", "de", "hu"] as const

export type AppLocale = (typeof APP_LOCALES)[number]

export const DEFAULT_APP_LOCALE: AppLocale = "en"

const TMDB_BY_LOCALE: Record<AppLocale, string> = {
	en: "en-US",
	de: "de-DE",
	hu: "hu-HU",
}

export const APP_LOCALE_OPTIONS: { label: string; value: AppLocale }[] = [
	{ label: "English", value: "en" },
	{ label: "Deutsch", value: "de" },
	{ label: "Magyar", value: "hu" },
]

/** Legacy explicit-choice cookie. No longer written. Cleared on the client so a stale value cannot steer API locale. */
export const APP_LOCALE_COOKIE = "mymdb_locale"

/** Primary browser language for a guest, after mount. English and unsupported tags stay on the default. */
export function guestLocaleFromLanguageTag(tag: string | undefined): AppLocale | null {
	const base = tag?.split("-")[0]?.toLowerCase()
	if (base === "de" || base === "hu") return base
	return null
}

export function isAppLocale(value: string): value is AppLocale {
	return (APP_LOCALES as readonly string[]).includes(value)
}

/** First supported language tag from `Accept-Language` (no cookie). */
export function localeFromAcceptLanguageHeader(
	header: string | undefined,
): AppLocale | null {
	if (!header) return null;
	for (const part of header.split(",")) {
		const tag = part.split(";")[0]?.trim();
		if (!tag) continue;
		const base = tag.split("-")[0]?.toLowerCase();
		if (base && isAppLocale(base)) return base;
	}
	return null;
}

export function normalizeAppLocale(value: unknown): AppLocale {
	if (typeof value === "string" && isAppLocale(value)) {
		return value
	}
	return DEFAULT_APP_LOCALE
}

export function appLocaleToTmdbLanguage(locale: AppLocale | string): string {
	const normalized = normalizeAppLocale(locale)
	return TMDB_BY_LOCALE[normalized]
}

/** ISO 639-1 for gallery image ranking (en, de, hu). */
export function appLocaleToIso639(locale: AppLocale | string): string {
	return normalizeAppLocale(locale)
}

export function tmdbLanguageToIso639(tmdbLanguage: string): AppLocale {
	const base = tmdbLanguage.split("-")[0] ?? DEFAULT_APP_LOCALE
	return isAppLocale(base) ? base : DEFAULT_APP_LOCALE
}