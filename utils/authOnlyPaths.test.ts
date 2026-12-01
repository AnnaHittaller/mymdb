import { describe, expect, it } from "vitest";
import { isAuthOnlyPath } from "./authOnlyPaths";

describe("isAuthOnlyPath", () => {
	it("matches signed-in-only pages", () => {
		for (const path of [
			"/browse",
			"/favorites",
			"/movie/550",
			"/show/1",
			"/lists/my-list",
			"/lists/c/uuid",
			"/profile/settings",
		]) {
			expect(isAuthOnlyPath(path), path).toBe(true);
		}
	});

	it("excludes public pages", () => {
		for (const path of ["/", "/login", "/register", "/legal", "/s/share", "/trending/movies"]) {
			expect(isAuthOnlyPath(path), path).toBe(false);
		}
	});
});