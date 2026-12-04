import { unref } from "vue"
import { normalizeAppLocale } from "~/domain/locale/appLocale"

/** Current UI locale for TMDB-backed `/api/*` `language` query params. */
export function catalogLanguageParam() {
	return normalizeAppLocale(unref(useNuxtApp().$i18n.locale))
}
