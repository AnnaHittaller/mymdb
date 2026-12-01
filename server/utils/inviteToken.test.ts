import { describe, expect, it } from "vitest";
import { createInviteToken, hashInviteToken, inviteAcceptPath } from "./inviteToken";

describe("invite tokens", () => {
	it("hashes the raw token and keeps it out of the path's query", () => {
		expect(hashInviteToken("same")).toBe(hashInviteToken("same"));
		expect(hashInviteToken("same")).not.toBe(hashInviteToken("other"));
		const issued = createInviteToken();
		expect(issued.tokenHash).toBe(hashInviteToken(issued.token));
		expect(inviteAcceptPath(issued.token)).toBe(`/lists/join/${issued.token}`);
		expect(issued.token.includes("/")).toBe(false);
	});
});
