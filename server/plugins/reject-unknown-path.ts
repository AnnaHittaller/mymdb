import { send, sendRedirect, toEventHandler, type H3Event } from "h3";
import { isAuthOnlyPath } from "../../utils/authOnlyPaths";
import { isKnownAppPath } from "../utils/knownAppPath";
import { needsSignedInCatalog } from "../utils/needsSignedInCatalog";

const CACHE_CONTROL = "public, s-maxage=86400, stale-while-revalidate=86400";

function isExternalRequest(event: H3Event): boolean {
	return Boolean(
		getRequestHeader(event, "x-forwarded-for")
			|| getRequestHeader(event, "x-nf-client-connection-ip"),
	);
}

export default defineNitroPlugin((nitroApp) => {
	const guard = defineEventHandler(async (event) => {
		if (process.env.NODE_ENV !== "production") return;

		const method = event.method;
		if (method !== "GET" && method !== "HEAD") return;

		const pathname = getRequestURL(event).pathname;

		if (!getCookie(event, "__session") && isAuthOnlyPath(pathname)) {
			const url = getRequestURL(event);
			const redirect = encodeURIComponent(`${url.pathname}${url.search}`);
			return sendRedirect(event, `/login?redirect=${redirect}`, 302);
		}

		if (
			!getCookie(event, "__session")
			&& pathname.startsWith("/api/")
			&& needsSignedInCatalog(pathname)
		) {
			setResponseStatus(event, 401);
			setHeader(event, "Content-Type", "text/plain; charset=utf-8");
			setHeader(event, "Vary", "Cookie");
			setHeader(event, "Netlify-CDN-Cache-Control", CACHE_CONTROL);
			setHeader(event, "Cache-Control", CACHE_CONTROL);
			return send(
				event,
				method === "HEAD" ? "" : "Unauthorized",
				"text/plain; charset=utf-8",
			);
		}

		if (isKnownAppPath(pathname)) {
			if (isExternalRequest(event) && !pathname.startsWith("/api/")) {
				console.info(`[req] ${method} ${pathname}`);
			}
			return;
		}

		setResponseStatus(event, 404);
		setHeader(event, "X-Robots-Tag", "noindex, nofollow");

		if (getCookie(event, "__session")) {
			setHeader(event, "Cache-Control", "private, no-store");
		} else {
			setHeader(event, "Vary", "Cookie");
			setHeader(event, "Netlify-CDN-Cache-Control", CACHE_CONTROL);
			setHeader(event, "Cache-Control", CACHE_CONTROL);
		}

		await send(
			event,
			method === "HEAD" ? "" : "Not Found",
			"text/plain; charset=utf-8",
		);
	});

	nitroApp.h3App.stack.unshift({
		route: "/",
		handler: toEventHandler(guard),
	});
});