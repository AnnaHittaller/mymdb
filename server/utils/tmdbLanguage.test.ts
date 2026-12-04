import { describe, expect, it } from "vitest"
import { pickAppLocaleFromRequest, resolveTmdbLanguage } from "./tmdbLanguage"

describe("tmdbLanguage", () => {
	it("resolves language from override", () => {
		expect(resolveTmdbLanguage(undefined, "hu")).toBe("hu-HU")
		expect(resolveTmdbLanguage()).toBe("en-US")
	})

	it("prefers an explicit query/override over the request header", () => {
		expect(
			pickAppLocaleFromRequest({
				override: "en",
				header: "hu",
				acceptLanguage: "hu-HU,hu;q=0.9",
			}),
		).toBe("en")
	})

	it("prefers the request header over Accept-Language", () => {
		expect(
			pickAppLocaleFromRequest({
				header: "hu",
				acceptLanguage: "de-DE,de;q=0.9",
			}),
		).toBe("hu")
	})

	it("falls back to Accept-Language", () => {
		expect(
			pickAppLocaleFromRequest({
				acceptLanguage: "hu-HU,hu;q=0.9",
			}),
		).toBe("hu")
	})
})