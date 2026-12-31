import { appLocaleToTmdbLanguage, normalizeAppLocale } from "~/domain/locale/appLocale"

function regionDisplayNames(appLocale: string): Intl.DisplayNames {
	const intlLocale = appLocaleToTmdbLanguage(normalizeAppLocale(appLocale))
	return new Intl.DisplayNames([intlLocale], { type: "region" })
}

export function sortLocaleForCountryLabels(appLocale: string): string {
	return appLocaleToTmdbLanguage(normalizeAppLocale(appLocale))
}

/** Localized country/region label for ISO 3166-1 alpha-2 (TMDB watch region). */
export function countryDisplayName(
	iso3166_1: string,
	appLocale: string,
	englishFallback?: string,
): string {
	const code = iso3166_1.trim().toUpperCase()
	if (!code) return englishFallback ?? iso3166_1
	try {
		const name = regionDisplayNames(appLocale).of(code)
		if (name && name !== code) return name
	} catch {
		// Intl unavailable or locale unsupported
	}
	return englishFallback ?? code
}