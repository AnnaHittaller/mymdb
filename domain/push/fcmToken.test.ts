import { describe, expect, it } from "vitest";
import { fcmTokenHash, isFcmRegistrationToken } from "./fcmToken";

describe("fcm registration tokens", () => {
	it("hashes the same token to a stable doc id", () => {
		const token = "a".repeat(40);
		expect(fcmTokenHash(token)).toBe(fcmTokenHash(token));
		expect(fcmTokenHash(token)).not.toBe(fcmTokenHash(`${token}b`));
	});

	it("rejects blank and oversized tokens", () => {
		expect(isFcmRegistrationToken("short")).toBe(false);
		expect(isFcmRegistrationToken(`tok ${"a".repeat(30)}`)).toBe(false);
		expect(isFcmRegistrationToken("a".repeat(40))).toBe(true);
		expect(isFcmRegistrationToken("a".repeat(4097))).toBe(false);
	});
});
