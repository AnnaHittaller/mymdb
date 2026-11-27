import { describe, expect, it } from "vitest"
import { filterDtdItemCandidates } from "./filterDtdItemCandidates"
import type { DtdItemSearchResult } from "~/types/dtd"

function row(partial: Partial<DtdItemSearchResult> & Pick<DtdItemSearchResult, "id" | "name">): DtdItemSearchResult {
	return {
		itemTypeId: 15,
		itemTypeName: "Movie",
		...partial,
	}
}

describe("filterDtdItemCandidates", () => {
	it("keeps a TMDB id match from search results", () => {
		const results = [row({ id: 1, name: "Untitled Yet", tmdbId: 1209723, releaseYear: 2026 })]
		expect(
			filterDtdItemCandidates(results, "movie", "1209723", "Yeh Prem Mol Liya", 2026),
		).toEqual(results)
	})

	it("does not keep unrelated movies that only share a release year", () => {
		const results = [
			row({ id: 1, name: "Other Film", releaseYear: 2026, tmdbId: 999 }),
			row({ id: 2, name: "Another", releaseYear: 2026 }),
		]
		expect(
			filterDtdItemCandidates(results, "movie", "1209723", "Yeh Prem Mol Liya", 2026),
		).toEqual([])
	})

	it("keeps an exact title match when TMDB id is missing on the DTD row", () => {
		const results = [row({ id: 1, name: "Yeh Prem Mol Liya", releaseYear: 2026 })]
		expect(
			filterDtdItemCandidates(results, "movie", "1209723", "Yeh Prem Mol Liya", 2026),
		).toEqual(results)
	})
})