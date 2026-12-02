const PUBLIC_CATALOG = new Set([
	"/api/catalog/trending",
	"/api/catalog/trending-hero",
	"/api/catalog/upcoming",
	"/api/catalog/videos",
]);

/** Anonymous home/catalog shell only. Everything else under these prefixes needs __session. */
export function needsSignedInCatalog(pathname: string): boolean {
	if (pathname.startsWith("/api/share/lists/")) return true;
	if (pathname.startsWith("/api/keywords")) return true;
	if (pathname.startsWith("/api/movies/")) return true;
	if (pathname.startsWith("/api/tv/")) return true;
	if (pathname.startsWith("/api/catalog/")) return !PUBLIC_CATALOG.has(pathname);
	return false;
}