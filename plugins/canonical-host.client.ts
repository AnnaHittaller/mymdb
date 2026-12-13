import { CANONICAL_PRODUCTION_ORIGIN, isFirebaseHostingHost } from "~/utils/publicAppOrigin";

/**
 * Firebase Hosting aliases are a different origin than the installed PWA.
 * Keep `/__/auth` on that host so Google redirect/popup handlers still work.
 */
export default defineNuxtPlugin(() => {
	if (!import.meta.client) return;
	const host = location.hostname;
	if (!isFirebaseHostingHost(host)) return;
	if (location.pathname.startsWith("/__/auth")) return;
	const next = new URL(CANONICAL_PRODUCTION_ORIGIN);
	next.pathname = location.pathname;
	next.search = location.search;
	next.hash = location.hash;
	location.replace(next.href);
});
