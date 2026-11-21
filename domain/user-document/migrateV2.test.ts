import { describe, expect, it } from "vitest";
import type { UserDocumentData } from "./types";
import type { UserList } from "../../types/list";
import type { UserMovie } from "../../types/movie";
import {
	LEGACY_FAVORITES_LIST_ID,
	MY_MOVIES_LIST_ID,
	WATCH_NEXT_LIST_ID,
} from "./listConstants";
import { migrateUserDocumentV2, defaultSystemLists } from "./migrateV2";

function legacyMovie(id: string, overrides: Partial<UserMovie> = {}): UserMovie {
	return {
		id,
		mediaType: "movie",
		title: `Movie ${id}`,
		rating: 7,
		poster: `/poster-${id}.jpg`,
		seen: false,
		memberships: [],
		next: false,
		timestamp: new Date("2024-01-01T00:00:00.000Z"),
		...overrides,
	};
}

function baseDoc(movies: UserMovie[] = [], lists: UserList[] = []): UserDocumentData {
	return {
		uid: "user-1",
		username: "anna",
		email: "anna@example.com",
		theme: "emerald",
		catalogPrefs: {
			region: null,
			movieGenreIds: [],
			tvGenreIds: [],
			watchProviderIds: [],
			keywordIds: [],
		},
		lists,
		movies,
		schemaVersion: 2,
	};
}

describe("migrateUserDocumentV2", () => {
	it("maps legacy watchlist to my-movies and next to watch-next", () => {
		const migrated = migrateUserDocumentV2(
			baseDoc([
				legacyMovie("a"),
				legacyMovie("b", { next: true, timestamp: new Date("2024-06-01T00:00:00.000Z") }),
			]),
		);

		expect(migrated.lists.map((list) => list.id)).toEqual([WATCH_NEXT_LIST_ID, MY_MOVIES_LIST_ID]);
		const a = migrated.movies.find((m) => m.id === "a")!;
		expect(a.memberships.map((m) => m.listId)).toEqual([MY_MOVIES_LIST_ID]);
		const b = migrated.movies.find((m) => m.id === "b")!;
		expect(b.memberships.map((m) => m.listId).sort()).toEqual(
			[MY_MOVIES_LIST_ID, WATCH_NEXT_LIST_ID].sort(),
		);
		expect(migrated.schemaVersion).toBe(2);
	});

	it("rewrites stored favorites id to my-movies", () => {
		const migrated = migrateUserDocumentV2(
			baseDoc(
				[
					{
						...legacyMovie("a"),
						memberships: [{ listId: LEGACY_FAVORITES_LIST_ID, joinedAt: new Date() }],
					},
				],
				[
					{
						id: LEGACY_FAVORITES_LIST_ID,
						kind: "system",
						name: "Favorites",
						renamable: false,
						createdAt: new Date(0),
					},
					{
						id: WATCH_NEXT_LIST_ID,
						kind: "system",
						name: "Watch next",
						renamable: true,
						createdAt: new Date(0),
					},
				],
			),
		);

		expect(migrated.lists.find((l) => l.id === MY_MOVIES_LIST_ID)?.renamable).toBe(true);
		expect(migrated.lists.find((l) => l.id === WATCH_NEXT_LIST_ID)?.renamable).toBe(false);
		expect(migrated.movies[0]!.memberships[0]!.listId).toBe(MY_MOVIES_LIST_ID);
	});

	it("seeds default lists for empty library", () => {
		const migrated = migrateUserDocumentV2(baseDoc());
		expect(migrated.movies).toEqual([]);
		expect(migrated.lists).toEqual(defaultSystemLists());
	});

	it("is idempotent for v2 documents", () => {
		const once = migrateUserDocumentV2(baseDoc([legacyMovie("a")]));
		const twice = migrateUserDocumentV2(once);
		expect(twice).toEqual(once);
	});
});