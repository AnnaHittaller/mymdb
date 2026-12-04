import { getCurrentUser } from "vuefire";
import { APP_LOCALE_COOKIE, guestLocaleFromLanguageTag } from "~/domain/locale/appLocale";

/**
 * Anonymous HTML is English so the edge cache has one copy.
 * After mount, a guest whose primary language is de or hu switches once.
 * A signed-in user keeps the locale on their document (`useLocaleProfileSync`).
 */
export default defineNuxtPlugin((nuxtApp) => {
	const localeCookie = useCookie<string | null>(APP_LOCALE_COOKIE, {
		path: "/",
		sameSite: "lax",
		secure: true,
	});

	nuxtApp.hook("app:mounted", async () => {
		if (localeCookie.value) localeCookie.value = null;

		const user = await getCurrentUser();
		if (user) return;

		const next = guestLocaleFromLanguageTag(navigator.language);
		if (!next) return;

		const current = nuxtApp.$i18n.locale;
		const code = typeof current === "string" ? current : current.value;
		if (code === next) return;
		await nuxtApp.$i18n.setLocale(next);
	});
});
