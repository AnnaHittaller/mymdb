import {
	APP_LOCALE_COOKIE,
	normalizeAppLocale,
} from "~/domain/locale/appLocale";

/** Hydrate vue-i18n from a prior explicit locale cookie (SSR avoids setting this cookie). */
export default defineNuxtPlugin(() => {
	const stored = useCookie<string>(APP_LOCALE_COOKIE);
	if (!stored.value) return;
	const { locale, setLocale } = useI18n();
	const normalized = normalizeAppLocale(stored.value);
	if (normalizeAppLocale(locale.value) !== normalized) {
		void setLocale(normalized);
	}
});