import { describe, expect, it } from "vitest";
import { needsSignedInCatalog } from "./needsSignedInCatalog";

describe("needsSignedInCatalog", () => {
	it("allows anonymous catalog shell", () => {
		for (const path of [
			"/api/catalog/trending",
			"/api/catalog/trending-hero",
			"/api/catalog/upcoming",
			"/api/catalog/videos",
		]) {
			expect(needsSignedInCatalog(path), path).toBe(false);
		}
	});

	it("requires session for browse, summaries, and TMDB detail APIs", () => {
		for (const path of [
			"/api/catalog/browse",
			"/api/catalog/summaries",
			"/api/movies/genres",
			"/api/movies/550",
			"/api/tv/genres",
		]) {
			expect(needsSignedInCatalog(path), path).toBe(true);
		}
	});
});