import { describe, expect, it } from "vitest";
import { collabErrorCode, collabErrorMessage } from "./collabErrorMessage";

describe("collabErrorMessage", () => {
	it("reads a Nitro error code and message", () => {
		const error = {
			data: {
				message: "This invite link is no longer valid.",
				data: { code: "invalid_invite" },
			},
		};
		expect(collabErrorCode(error)).toBe("invalid_invite");
		expect(collabErrorMessage(error, "fallback")).toBe("This invite link is no longer valid.");
	});

	it("falls back when the payload is empty", () => {
		expect(collabErrorCode({})).toBeUndefined();
		expect(collabErrorMessage(new Error("  "), "fallback")).toBe("fallback");
	});
});
