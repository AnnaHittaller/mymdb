const EXACT_PATHS = new Set([
	"/",
	"/about",
	"/browse",
	"/coming-soon",
	"/contact",
	"/discover",
	"/favorites",
	"/forgot-password",
	"/legal",
	"/login",
	"/my-movies",
	"/register",
	"/search",
	"/watch-next",
]);

const ROOT_STATIC_FILES =
	/^\/(robots\.txt|404\.txt|sw\.js|favicon\.ico|manifest\.webmanifest|workbox-[\w-]+\.js)$/i;

const ROOT_IMAGES =
	/^\/(pwa-192x192|pwa-512x512|apple-touch-icon|maskable-icon-512x512|og-mymdb|tmdb-logo)\.(png|svg|ico|webp)$/i;

/** Nitro routes and built public assets. Everything else is treated as scanner junk in production. */
export function isKnownAppPath(pathname: string): boolean {
	if (EXACT_PATHS.has(pathname)) return true;
	if (pathname.startsWith("/api/")) return true;
	if (pathname.startsWith("/_nuxt")) return true;
	if (pathname.startsWith("/_fonts")) return true;
	if (pathname.startsWith("/.well-known/")) return true;
	if (ROOT_STATIC_FILES.test(pathname)) return true;
	if (ROOT_IMAGES.test(pathname)) return true;
	if (/^\/movie\/[^/]+$/.test(pathname)) return true;
	if (/^\/show\/[^/]+$/.test(pathname)) return true;
	if (pathname.startsWith("/trending/")) return true;
	if (pathname.startsWith("/lists")) return true;
	if (/^\/s\/[^/]+$/.test(pathname)) return true;
	if (pathname === "/profile" || pathname.startsWith("/profile/")) {
		return true;
	}
	return false;
}