import { describe, expect, it } from "vitest";
import {
	idTokenIssuedAtSec,
	idTokenNeedsForceRefresh,
	SESSION_ID_TOKEN_REFRESH_AFTER_SEC,
} from "./sessionCookieMint";

function jwtWithIat(iat: number): string {
	const payload = btoa(JSON.stringify({ iat }))
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/, "");
	return `hdr.${payload}.sig`;
}

describe("sessionCookieMint", () => {
	it("reads iat from a JWT payload", () => {
		expect(idTokenIssuedAtSec(jwtWithIat(1_700_000_000))).toBe(1_700_000_000);
		expect(idTokenIssuedAtSec("not-a-jwt")).toBeNull();
	});

	it("force-refreshes only when the token is close to VueFire's 5 minute limit", () => {
		const iat = 1_000;
		const fresh = jwtWithIat(iat);
		expect(idTokenNeedsForceRefresh(fresh, iat + 30)).toBe(false);
		expect(
			idTokenNeedsForceRefresh(fresh, iat + SESSION_ID_TOKEN_REFRESH_AFTER_SEC),
		).toBe(true);
	});
});
