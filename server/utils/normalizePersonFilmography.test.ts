import { describe, expect, it } from "vitest";
import { normalizePersonFilmography } from "./normalizePersonFilmography";

describe("normalizePersonFilmography", () => {
	it("filters adult titles, dedupes by media id, and sorts by year desc", () => {
		const credits = normalizePersonFilmography([
			{
				id: 1,
				media_type: "movie",
				title: "Old Film",
				character: "A",
				poster_path: null,
				release_date: "1990-01-01",
				adult: false,
			},
			{
				id: 2,
				media_type: "tv",
				name: "Show",
				character: "",
				poster_path: null,
				first_air_date: "2020-01-01",
				adult: false,
			},
			{
				id: 2,
				media_type: "tv",
				name: "Show",
				character: "Lead",
				poster_path: null,
				first_air_date: "2019-01-01",
				adult: false,
			},
			{
				id: 3,
				media_type: "movie",
				title: "Adult",
				character: "X",
				release_date: "2001-01-01",
				adult: true,
			},
		]);

		expect(credits.map((entry) => entry.id)).toEqual([2, 1]);
		expect(credits[0]?.character).toBe("Lead");
		expect(credits[0]?.year).toBe(2019);
	});
});