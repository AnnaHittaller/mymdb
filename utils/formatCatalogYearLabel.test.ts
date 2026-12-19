import { describe, expect, it } from "vitest";
import { formatCatalogYearLabel } from "./formatCatalogYearLabel";

describe("formatCatalogYearLabel", () => {
	it("formats a movie year from releaseYear", () => {
		expect(formatCatalogYearLabel({ mediaType: "movie", releaseYear: 1999 })).toBe("1999");
	});

	it("formats a movie year from releaseDate", () => {
		expect(
			formatCatalogYearLabel({ mediaType: "movie", releaseDate: "2024-06-01" }),
		).toBe("2024");
	});

	it("returns empty when no premiere year", () => {
		expect(formatCatalogYearLabel({ mediaType: "movie" })).toBe("");
	});

	it("shows single year when TV first and last air are the same year", () => {
		expect(
			formatCatalogYearLabel({
				mediaType: "tv",
				releaseYear: 2025,
				lastAirYear: 2025,
				status: "Ended",
			}),
		).toBe("2025");
	});

	it("shows ended range across years", () => {
		expect(
			formatCatalogYearLabel({
				mediaType: "tv",
				releaseYear: 2017,
				lastAirYear: 2022,
				status: "Ended",
			}),
		).toBe("2017–2022");
	});

	it("shows open range for returning series", () => {
		expect(
			formatCatalogYearLabel({
				mediaType: "tv",
				releaseYear: 2017,
				lastAirYear: 2025,
				status: "Returning Series",
			}),
		).toBe("2017–");
	});

	it("shows premiere only when last air year is missing", () => {
		expect(
			formatCatalogYearLabel({
				mediaType: "tv",
				releaseYear: 2025,
				status: "Returning Series",
			}),
		).toBe("2025");
	});
});