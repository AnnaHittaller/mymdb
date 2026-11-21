import { describe, expect, it } from "vitest"
import { matchUserWatchProviders } from "./matchUserWatchProviders"

describe("matchUserWatchProviders", () => {
	it("returns flatrate matches for selected provider ids in the region", () => {
		const result = matchUserWatchProviders({
			region: "DE",
			providerIds: [8, 337],
			results: {
				DE: {
					flatrate: [
						{ provider_id: 8, provider_name: "Netflix", logo_path: "/n.png", display_priority: 1 },
						{ provider_id: 9, provider_name: "Prime", logo_path: null, display_priority: 2 },
					],
					rent: [{ provider_id: 8, provider_name: "Netflix", logo_path: null }],
				},
			},
		})
		expect(result.hasRegionData).toBe(true)
		expect(result.available).toBe(true)
		expect(result.matches.map((entry) => entry.provider_id)).toEqual([8])
	})

	it("ignores free and rent buckets", () => {
		const result = matchUserWatchProviders({
			region: "US",
			providerIds: [8],
			results: {
				US: {
					free: [{ provider_id: 8, provider_name: "Netflix", logo_path: null }],
					flatrate: [],
				},
			},
		})
		expect(result.hasRegionData).toBe(true)
		expect(result.available).toBe(false)
		expect(result.matches).toEqual([])
	})

	it("reports missing region data", () => {
		const result = matchUserWatchProviders({
			region: "DE",
			providerIds: [8],
			results: { US: { flatrate: [{ provider_id: 8, provider_name: "Netflix", logo_path: null }] } },
		})
		expect(result.hasRegionData).toBe(false)
		expect(result.available).toBe(false)
	})

	it("returns empty when no provider ids", () => {
		const result = matchUserWatchProviders({
			region: "DE",
			providerIds: [],
			results: { DE: { flatrate: [{ provider_id: 8, provider_name: "Netflix", logo_path: null }] } },
		})
		expect(result.hasRegionData).toBe(false)
		expect(result.matches).toEqual([])
	})
})