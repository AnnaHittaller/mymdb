import type { H3Event } from "h3"
import {
	appLocaleToTmdbLanguage,
	DEFAULT_APP_LOCALE,
	localeFromAcceptLanguageHeader,
	normalizeAppLocale,
} from "~/domain/locale/appLocale"

/** Prefer an explicit request locale over Accept-Language. `mymdb_locale` is not consulted. */
export function pickAppLocaleFromRequest(options: {
	override?: string | null
	header?: string | null
	acceptLanguage?: string
}) {
	if (options.override) return normalizeAppLocale(options.override)
	if (options.header) return normalizeAppLocale(options.header)
	const fromAccept = localeFromAcceptLanguageHeader(options.acceptLanguage)
	if (fromAccept) return fromAccept
	return DEFAULT_APP_LOCALE
}

export function resolveTmdbLanguage(event?: H3Event, override?: string): string {
	if (!event) {
		return appLocaleToTmdbLanguage(pickAppLocaleFromRequest({ override }))
	}
	const query = getQuery(event)
	const queryLanguage = typeof query.language === "string" ? query.language : undefined
	return appLocaleToTmdbLanguage(
		pickAppLocaleFromRequest({
			override: override ?? queryLanguage,
			header: getRequestHeader(event, "x-mymdb-locale"),
			acceptLanguage: getRequestHeader(event, "accept-language"),
		}),
	)
}