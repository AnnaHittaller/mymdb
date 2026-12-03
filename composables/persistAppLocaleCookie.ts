import { APP_LOCALE_COOKIE, normalizeAppLocale, type AppLocale } from "~/domain/locale/appLocale";

/** Client-only: persist an explicit locale choice (not sent on anonymous SSR). */
export function persistAppLocaleCookie(locale: AppLocale): void {
	if (import.meta.server) return;
	const cookie = useCookie<string>(APP_LOCALE_COOKIE, {
		path: "/",
		sameSite: "lax",
		secure: true,
		maxAge: 60 * 60 * 24 * 365,
	});
	cookie.value = normalizeAppLocale(locale);
}