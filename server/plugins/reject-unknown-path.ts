import { send, toEventHandler } from "h3";
import { isKnownAppPath } from "../utils/knownAppPath";

const CACHE_CONTROL = "public, s-maxage=86400, stale-while-revalidate=86400";

export default defineNitroPlugin((nitroApp) => {
	const guard = defineEventHandler(async (event) => {
		if (process.env.NODE_ENV !== "production") return;

		const method = event.method;
		if (method !== "GET" && method !== "HEAD") return;

		const pathname = getRequestURL(event).pathname;
		if (isKnownAppPath(pathname)) {
			// NETLIFY is not always set on the function runtime; NODE_ENV is.
			console.info(`[req] ${method} ${pathname}`);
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