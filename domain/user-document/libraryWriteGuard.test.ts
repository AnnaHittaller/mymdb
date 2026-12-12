import { describe, expect, it } from "vitest";
import { metadataOnlyPatch, savedMoviesWereDropped, savedSeenKeysWereDropped } from "./libraryWriteGuard";

describe("savedMoviesWereDropped", () => {
	it("allows a complete read", () => {
		expect(savedMoviesWereDropped({ movies: [{ id: "1" }, { id: "2" }] }, 2)).toBe(false);
	});

	it("allows a document that has no movies field", () => {
		expect(savedMoviesWereDropped({ theme: "emerald" }, 0)).toBe(false);
	});

	it("refuses a read that dropped every saved title", () => {
		expect(savedMoviesWereDropped({ movies: [{ id: "1" }, { id: "2" }] }, 0)).toBe(true);
	});

	it("refuses a movies field that is not an array", () => {
		expect(savedMoviesWereDropped({ movies: { "1": { title: "Film" } } }, 0)).toBe(true);
	});
});

describe("savedSeenKeysWereDropped", () => {
	it("allows a missing field", () => {
		expect(savedSeenKeysWereDropped({ movies: [] }, 0)).toBe(false);
	});

	it("allows a complete read of valid keys", () => {
		expect(savedSeenKeysWereDropped({ seenKeys: ["movie:1", "tv:2", "nope"] }, 2)).toBe(false);
	});

	it("ignores duplicate keys", () => {
		expect(savedSeenKeysWereDropped({ seenKeys: ["movie:1", "movie:1"] }, 1)).toBe(false);
	});

	it("refuses a read that dropped a valid key", () => {
		expect(savedSeenKeysWereDropped({ seenKeys: ["movie:1", "tv:2"] }, 1)).toBe(true);
	});

	it("refuses a seenKeys field that is not an array", () => {
		expect(savedSeenKeysWereDropped({ seenKeys: { "movie:1": true } }, 0)).toBe(true);
	});
});

describe("metadataOnlyPatch", () => {
	const library = {
		movies: [{ id: "1", title: "Film" }],
		lists: [{ id: "my-movies", name: "My movies" }],
		theme: "emerald",
		locale: "hu",
		catalogPrefs: { region: "HU" },
	};

	it("patches locale without sending the library", () => {
		expect(metadataOnlyPatch(library, { ...library, locale: "en" })).toEqual({ locale: "en" });
	});

	it("patches an explicit push preference without sending the library", () => {
		expect(metadataOnlyPatch(library, { ...library, collabPushEnabled: false })).toEqual({
			collabPushEnabled: false,
		});
	});

	it("returns an empty patch when nothing changed", () => {
		expect(metadataOnlyPatch(library, { ...library })).toEqual({});
	});

	it("returns null when movies changed so the caller writes the whole document", () => {
		expect(metadataOnlyPatch(library, { ...library, movies: [] })).toBeNull();
	});

	it("returns null when seen keys changed so the caller writes the whole document", () => {
		expect(metadataOnlyPatch(library, { ...library, seenKeys: ["movie:1"] })).toBeNull();
	});
});
