/** SSR auth middleware pages — guests should not run the full render (bots probe these heavily). */
const AUTH_ONLY_EXACT = new Set([
	"/browse",
	"/favorites",
	"/my-movies",
	"/watch-next",
	"/search",
	"/discover",
	"/profile",
	"/lists",
]);

export function isAuthOnlyPath(pathname: string): boolean {
	if (AUTH_ONLY_EXACT.has(pathname)) return true;
	if (/^\/movie\/[^/]+$/.test(pathname)) return true;
	if (/^\/show\/[^/]+$/.test(pathname)) return true;
	if (pathname.startsWith("/profile/")) return true;
	if (pathname.startsWith("/lists/")) return true;
	return false;
}

/** Netlify edge `config.path` entries (must match isAuthOnlyPath coverage). */
export const GUEST_AUTH_EDGE_PATHS = [
	"/movie/*",
	"/show/*",
	"/browse",
	"/favorites",
	"/my-movies",
	"/watch-next",
	"/search",
	"/discover",
	"/profile",
	"/profile/*",
	"/lists",
	"/lists/*",
] as const;