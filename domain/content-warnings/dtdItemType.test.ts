import { describe, expect, it } from "vitest"
import { dtdItemTypeForMedia } from "~/constants/dtd"

describe("dtdItemTypeForMedia", () => {
	it("maps TMDB media types to DTD itemTypeName", () => {
		expect(dtdItemTypeForMedia("movie")).toBe("Movie")
		expect(dtdItemTypeForMedia("tv")).toBe("TV Show")
	})
})