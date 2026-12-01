const PUBLIC_CATALOG = new Set([
	"/api/catalog/trending",
	"/api/catalog/trending-hero",
	"/api/catalog/upcoming",
	"/api/catalog/videos",
]);

const PUBLIC_MOVIE = new Set([
	"/api/movies/genres",
	"/api/movies/trending",
]);

const PUBLIC_TV = new Set([
	"/api/tv/genres",
]);

function needsSignedInCatalog(pathname: string): boolean {
	if (pathname.startsWith("/api/share/lists/")) return true;
	if (pathname.startsWith("/api/keywords")) return true;
	if (pathname.startsWith("/api/movies/")) return !PUBLIC_MOVIE.has(pathname);
	if (pathname.startsWith("/api/tv/")) return !PUBLIC_TV.has(pathname);
	if (pathname.startsWith("/api/catalog/")) return !PUBLIC_CATALOG.has(pathname);
	return false;
}

export default defineEventHandler(async (event) => {
	const pathname = getRequestURL(event).pathname;
	if (!needsSignedInCatalog(pathname)) return;
	await requireAuthUid(event);
});
