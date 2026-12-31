import { describe, expect, it } from "vitest"
import { countryDisplayName, sortLocaleForCountryLabels } from "./countryDisplayName"

describe("countryDisplayName", () => {
	it("returns German label for DE in Hungarian", () => {
		expect(countryDisplayName("DE", "hu", "Germany")).toBe("Németország")
	})

	it("returns German label for DE in German", () => {
		expect(countryDisplayName("DE", "de", "Germany")).toBe("Deutschland")
	})

	it("falls back to english_name when code is invalid", () => {
		expect(countryDisplayName("", "en", "Fallback")).toBe("Fallback")
	})
})

describe("sortLocaleForCountryLabels", () => {
	it("maps app locale to BCP 47 for localeCompare", () => {
		expect(sortLocaleForCountryLabels("hu")).toBe("hu-HU")
	})
})