import { describe, expect, it } from "vitest"
import { mergeTopicItemStats } from "./mergeTopicItemStats"

describe("mergeTopicItemStats", () => {
	it("sums yes/no across duplicate items", () => {
		const merged = mergeTopicItemStats([
			[
				{
					topicItemId: 1,
					topicId: 189,
					topicName: "an animal dies",
					itemId: 100,
					yesSum: 1,
					noSum: 0,
					numComments: 0,
					severity: null,
				},
			],
			[
				{
					topicItemId: 2,
					topicId: 189,
					topicName: "an animal dies",
					itemId: 200,
					yesSum: 0,
					noSum: 1,
					numComments: 0,
					severity: null,
				},
			],
		])
		expect(merged).toHaveLength(1)
		expect(merged[0]?.yesSum).toBe(1)
		expect(merged[0]?.noSum).toBe(1)
	})
})