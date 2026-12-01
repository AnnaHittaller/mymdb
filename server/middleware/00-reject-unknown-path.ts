import { isKnownAppPath } from "../utils/knownAppPath";

const CACHE_CONTROL = "public, s-maxage=86400, stale-while-revalidate=86400";

export default defineEventHandler((event) => {
	if (!import.meta.prod) return;

	const method = event.method;
	if (method !== "GET" && method !== "HEAD") return;

	const pathname = getRequestURL(event).pathname;
	if (isKnownAppPath(pathname)) return;

	setResponseStatus(event, 404);
	setHeader(event, "Content-Type", "text/plain; charset=utf-8");
	setHeader(event, "X-Robots-Tag", "noindex, nofollow");

	if (getCookie(event, "__session")) {
		setHeader(event, "Cache-Control", "private, no-store");
		return method === "HEAD" ? undefined : "Not Found";
	}

	setHeader(event, "Vary", "Cookie");
	setHeader(event, "Netlify-CDN-Cache-Control", CACHE_CONTROL);
	return method === "HEAD" ? undefined : "Not Found";
});