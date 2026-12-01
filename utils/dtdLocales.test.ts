import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

type DtdFile = {
	dtd: {
		topics: Record<string, string>
		categories: Record<string, string>
		groups: Record<string, string>
		severityLevels: Record<string, string>
	}
}

const localeDir = path.join(process.cwd(), "i18n/locales")

function loadDtd(code: "en" | "de" | "hu"): DtdFile {
	return JSON.parse(readFileSync(path.join(localeDir, `dtd.${code}.json`), "utf8")) as DtdFile
}

function sectionKeys(block: DtdFile, section: keyof DtdFile["dtd"]): string[] {
	return Object.keys(block.dtd[section]).sort()
}

describe("DTD locale files", () => {
	const en = loadDtd("en")
	const de = loadDtd("de")
	const hu = loadDtd("hu")

	for (const section of ["topics", "categories", "groups", "severityLevels"] as const) {
		it(`de and hu match en keys for ${section}`, () => {
			expect(sectionKeys(de, section)).toEqual(sectionKeys(en, section))
			expect(sectionKeys(hu, section)).toEqual(sectionKeys(en, section))
		})
	}

	it("de and hu translate topics (not English copy)", () => {
		for (const id of Object.keys(en.dtd.topics)) {
			expect(de.dtd.topics[id], `de topic ${id}`).not.toBe(en.dtd.topics[id])
			expect(hu.dtd.topics[id], `hu topic ${id}`).not.toBe(en.dtd.topics[id])
		}
	})
})