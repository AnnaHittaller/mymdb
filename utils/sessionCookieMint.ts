/** VueFire rejects ID tokens older than 5 minutes when minting `__session`. */
export const SESSION_ID_TOKEN_MAX_AGE_SEC = 5 * 60;

/** Refresh slightly before the server rejects the token. */
export const SESSION_ID_TOKEN_REFRESH_AFTER_SEC = 4 * 60;

export function idTokenIssuedAtSec(jwt: string): number | null {
	const part = jwt.split(".")[1];
	if (!part) return null;
	try {
		const padded = part.replace(/-/g, "+").replace(/_/g, "/");
		const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
		const json = JSON.parse(atob(padded + pad)) as { iat?: unknown };
		return typeof json.iat === "number" ? json.iat : null;
	} catch {
		return null;
	}
}

export function idTokenNeedsForceRefresh(
	jwt: string,
	nowSec = Math.floor(Date.now() / 1000),
): boolean {
	const iat = idTokenIssuedAtSec(jwt);
	if (iat == null) return true;
	return nowSec - iat >= SESSION_ID_TOKEN_REFRESH_AFTER_SEC;
}
