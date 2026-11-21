import { describe, expect, it } from "vitest"
import {
	dominantCommunitySeverityLabel,
	formatSeverityBreakdown,
	topicSurfacesAsConcern,
	triggerConsensus,
} from "./consensus"

describe("triggerConsensus", () => {
	it("requires minimum votes", () => {
		expect(triggerConsensus({ yesSum: 1, noSum: 0 })).toBe("insufficient")
	})

	it("returns yes when yes leads", () => {
		expect(triggerConsensus({ yesSum: 10, noSum: 2 })).toBe("yes")
	})

	it("returns no when no leads", () => {
		expect(triggerConsensus({ yesSum: 1, noSum: 5 })).toBe("no")
	})

	it("returns unclear on tie with enough votes", () => {
		expect(triggerConsensus({ yesSum: 5, noSum: 5 })).toBe("unclear")
	})
})

describe("topicSurfacesAsConcern", () => {
	it("treats consensus yes as a concern", () => {
		expect(topicSurfacesAsConcern("yes", 4, 1)).toBe(true)
	})

	it("surfaces early yes when votes are below consensus threshold", () => {
		expect(topicSurfacesAsConcern("insufficient", 1, 0)).toBe(true)
	})

	it("does not surface insufficient when no votes lead", () => {
		expect(topicSurfacesAsConcern("insufficient", 0, 1)).toBe(false)
		expect(topicSurfacesAsConcern("insufficient", 1, 1)).toBe(false)
	})
})

describe("severity labels", () => {
	const severity = {
		levels: ["Implied", "Depicted", "Excessive"],
		counts: [2, 9, 1],
		percents: [17, 75, 8],
		total: 12,
		verified: 2,
	}

	it("formats breakdown", () => {
		expect(formatSeverityBreakdown(severity)).toBe("Implied 17% · Depicted 75% · Excessive 8%")
	})

	it("picks dominant label", () => {
		expect(dominantCommunitySeverityLabel(severity)).toBe("Depicted")
	})
})