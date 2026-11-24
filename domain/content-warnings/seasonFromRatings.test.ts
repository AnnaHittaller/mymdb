import { describe, expect, it } from "vitest"
import { buildSeasonFromRatings, formatDtdPlaybackTimestamp, isYesRating } from "./seasonFromRatings"
import type { DtdRating } from "~/types/dtd"

function rating(partial: Partial<DtdRating> & Pick<DtdRating, "id" | "topicId">): DtdRating {
	return {
		yes: 1,
		no: 0,
		index1: 1,
		index2: 1,
		itemId: 99,
		triggerDescription: null,
		cueDescription: null,
		...partial,
	}
}

describe("seasonFromRatings", () => {
	const topics = new Map([[153, "a dog dies"]])
	const wanted = new Set([153])

	it("formats timestamps", () => {
		expect(formatDtdPlaybackTimestamp(0, 0, 0)).toBeNull()
		expect(formatDtdPlaybackTimestamp(1, 5, 3)).toBe("01:05:03")
	})

	it("ignores no votes", () => {
		expect(isYesRating({ yes: 0 })).toBe(false)
	})

	it("groups yes ratings by episode for the requested season", () => {
		const result = buildSeasonFromRatings(
			[
				rating({ id: 1, topicId: 153, index1: 1, index2: 4 }),
				rating({ id: 2, topicId: 153, index1: 1, index2: 2 }),
				rating({ id: 3, topicId: 153, index1: 2, index2: 1 }),
				rating({ id: 4, topicId: 153, yes: 0, index1: 1, index2: 5 }),
			],
			1,
			wanted,
			topics,
		)
		expect(result.episodes).toEqual([
			{ episodeNumber: 2, hits: [expect.objectContaining({ ratingId: 2 })] },
			{ episodeNumber: 4, hits: [expect.objectContaining({ ratingId: 1 })] },
		])
	})

	it("splits unspecified season and series buckets", () => {
		const result = buildSeasonFromRatings(
			[
				rating({ id: 10, topicId: 153, index1: -1, index2: -1 }),
				rating({ id: 11, topicId: 153, index1: 1, index2: -1 }),
			],
			1,
			wanted,
			topics,
		)
		expect(result.seriesUnspecified).toHaveLength(1)
		expect(result.seasonUnspecified).toHaveLength(1)
	})
})