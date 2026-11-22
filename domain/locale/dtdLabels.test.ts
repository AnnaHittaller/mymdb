import { describe, expect, it } from "vitest"
import {
	dtdCategoryLabel,
	dtdGroupLabel,
	dtdLabelFromI18nKey,
	dtdSeverityLevelMessageKey,
	dtdSeverityLevelSlug,
	dtdTopicMessageKey,
	dtdTopicLabel,
} from "./dtdLabels"

const messages = {
	dtd: {
		topics: { "153": "Ein Hund stirbt" },
		categories: { "56": "Tiertod" },
		groups: { "54": "Tiere" },
	},
}

describe("dtdLabels", () => {
	it("uses locale message when present", () => {
		expect(dtdTopicLabel(153, "a dog dies", "de", messages)).toBe("Ein Hund stirbt")
	})

	it("falls back to English from DTD", () => {
		expect(dtdTopicLabel(999, "unknown trigger", "de", messages)).toBe("unknown trigger")
	})

	it("resolves categories and groups", () => {
		expect(dtdCategoryLabel(56, "Animal Death", messages)).toBe("Tiertod")
		expect(dtdGroupLabel(54, "Animals", "Animals", messages)).toBe("Tiere")
	})

	it("builds stable severity slugs", () => {
		expect(dtdSeverityLevelSlug("Depicted")).toBe("depicted")
		expect(dtdSeverityLevelMessageKey("Depicted")).toBe("dtd.severityLevels.depicted")
	})

	it("resolves i18n keys and ignores non-string translate results", () => {
		const key = dtdTopicMessageKey(153)
		expect(
			dtdLabelFromI18nKey(
				key,
				"a dog dies",
				(k) => k === key,
				() => "Ein Hund stirbt",
			),
		).toBe("Ein Hund stirbt")
		expect(
			dtdLabelFromI18nKey(
				key,
				"a dog dies",
				() => true,
				() => ({ type: "compiled" }),
			),
		).toBe("a dog dies")
	})
})