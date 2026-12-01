const CACHE_CONTROL = "public, s-maxage=86400, stale-while-revalidate=86400";

function isAnonymousCacheable(pathname: string): boolean {
	if (
		pathname === "/"
		|| pathname === "/coming-soon"
		|| pathname === "/about"
		|| pathname === "/legal"
		|| pathname === "/contact"
		|| pathname === "/login"
		|| pathname === "/register"
		|| pathname === "/forgot-password"
	) {
		return true;
	}
	if (pathname.startsWith("/trending/")) return true;
	if (pathname.startsWith("/s/")) return true;
	if (
		pathname === "/api/catalog/trending"
		|| pathname === "/api/catalog/trending-hero"
		|| pathname === "/api/catalog/upcoming"
	) {
		return true;
	}
	if (pathname.startsWith("/api/configuration/")) return true;
	if (pathname.startsWith("/api/watch/")) return true;
	if (pathname.startsWith("/api/_nuxt_icon/")) return true;
	return false;
}

export default defineEventHandler((event) => {
	const pathname = getRequestURL(event).pathname;
	if (!isAnonymousCacheable(pathname)) return;

	if (getCookie(event, "__session")) {
		setHeader(event, "Cache-Control", "private, no-store");
		setHeader(event, "Netlify-CDN-Cache-Control", "no-store");
		return;
	}

	// Locale uses Accept-Language on first visit; Vary: Cookie blocked CDN reuse when i18n sets mymdb_locale.
	setHeader(event, "Vary", "Accept-Language");
	setHeader(event, "Netlify-CDN-Cache-Control", CACHE_CONTROL);
	setHeader(event, "Cache-Control", CACHE_CONTROL);
});
