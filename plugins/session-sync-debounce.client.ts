const SESSION_PATH = "/api/__session";
const MIN_GAP_MS = 10_000;

let inFlight: Promise<Response> | null = null;
let lastFinishedAt = 0;

function isSessionPost(input: RequestInfo | URL, init?: RequestInit): boolean {
	const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
	if (method !== "POST") return false;
	const url =
		typeof input === "string"
			? input
			: input instanceof URL
				? input.href
				: input.url;
	return url.includes(SESSION_PATH);
}

/** Collapse runaway vuefire POST /api/__session loops into one in-flight request per window. */
export default defineNuxtPlugin(() => {
	if (import.meta.server) return;
	const nativeFetch = globalThis.fetch.bind(globalThis);
	globalThis.fetch = async (input, init) => {
		if (!isSessionPost(input, init)) {
			return nativeFetch(input, init);
		}
		const now = Date.now();
		if (inFlight) return inFlight;
		if (now - lastFinishedAt < MIN_GAP_MS) {
			return new Response(null, { status: 201, statusText: "Created" });
		}
		inFlight = nativeFetch(input, init).finally(() => {
			inFlight = null;
			lastFinishedAt = Date.now();
		});
		return inFlight;
	};
});