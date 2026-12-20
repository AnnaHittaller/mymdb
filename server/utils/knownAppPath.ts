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
	/^\/(pwa-192x192|pwa-512x512|apple-touch-icon|maskable-icon-512x512|notification-badge-96|og-mymdb|tmdb-logo)\.(png|svg|ico|webp)$/i;

const CATALOG_APIS = new Set([
	"/api/catalog/trending",
	"/api/catalog/trending-hero",
	"/api/catalog/upcoming",
	"/api/catalog/browse",
	"/api/catalog/search",
	"/api/catalog/discover",
	"/api/catalog/summaries",
	"/api/catalog/videos",
	"/api/catalog/title-watch-availability",
]);

function isKnownApiPath(pathname: string): boolean {
	if (pathname === "/api/__session") return true;
	if (pathname.startsWith("/api/_nuxt_icon/")) return true;
	if (pathname.startsWith("/api/configuration/")) return true;
	if (pathname.startsWith("/api/watch/")) return true;
	if (pathname.startsWith("/api/collab/")) return true;
	if (pathname.startsWith("/api/content-warnings/")) return true;
	if (CATALOG_APIS.has(pathname)) return true;
	if (pathname === "/api/share/lists" || pathname.startsWith("/api/share/lists/")) {
		return true;
	}
	if (
		/^\/api\/movies\/(?:trending|genres|search|discover|summaries|recommendations)$/.test(
			pathname,
		)
	) {
		return true;
	}
	if (pathname === "/api/movies/person/search") return true;
	if (/^\/api\/movies\/person\/\d+\/credits$/.test(pathname)) return true;
	if (/^\/api\/movies\/\d+$/.test(pathname)) return true;
	if (
		/^\/api\/tv\/(?:genres|recommendations|\d+(?:\/season\/\d+)?)$/.test(
			pathname,
		)
	) {
		return true;
	}
	if (/^\/api\/keywords\/(?:search|\d+)$/.test(pathname)) return true;
	return false;
}

/** Nitro routes and built public assets. Everything else is treated as scanner junk in production. */
export function isKnownAppPath(pathname: string): boolean {
	if (EXACT_PATHS.has(pathname)) return true;
	if (pathname.startsWith("/api/")) return isKnownApiPath(pathname);
	if (pathname.startsWith("/_nuxt")) return true;
	if (pathname.startsWith("/_i18n/")) return true;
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