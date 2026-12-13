/** Installed PWA and invite links. Do not use Firebase Hosting aliases. */
export const CANONICAL_PRODUCTION_ORIGIN = "https://mymdb.eu";

export function isFirebaseHostingHost(hostname: string): boolean {
	return hostname.endsWith(".firebaseapp.com") || hostname.endsWith(".web.app");
}

export function publicAppOriginForRequest(requestOrigin: string, envUrl?: string): string {
	let hostname = "";
	try {
		hostname = new URL(requestOrigin).hostname;
	} catch {
		return CANONICAL_PRODUCTION_ORIGIN;
	}
	if (!isFirebaseHostingHost(hostname)) {
		return requestOrigin.replace(/\/$/, "");
	}
	const fromEnv = envUrl?.replace(/\/$/, "") ?? "";
	if (fromEnv.startsWith("http")) {
		try {
			if (!isFirebaseHostingHost(new URL(fromEnv).hostname)) return fromEnv;
		} catch {
			// Fall through to the production origin.
		}
	}
	return CANONICAL_PRODUCTION_ORIGIN;
}
