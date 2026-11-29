import { describe, expect, it } from "vitest";
import { buildPublishedCollaborativeListSnapshot, buildPublishedListSnapshot } from "./buildPublishedListSnapshot";
import { ShareListNotFoundError } from "./errors";
import { DEFAULT_CATALOG_PREFS } from "../user-document/catalogPrefs";
import { defaultSystemLists, migrateUserDocumentV2 } from "../user-document/migrateV2";
import { MY_MOVIES_LIST_ID, MY_MOVIES_SEED_NAME } from "../user-document/listConstants";
import type { UserDocumentData } from "../user-document/types";
import type { UserMovie } from "../../types/movie";

function user(movies: UserMovie[], lists = defaultSystemLists()): UserDocumentData {
	return migrateUserDocumentV2({
		uid: "user-1",
		username: "anna",
		email: "anna@example.com",
		theme: "emerald",
		catalogPrefs: { ...DEFAULT_CATALOG_PREFS },
		lists,
		movies,
	});
}

describe("buildPublishedListSnapshot", () => {
	it("maps list items and attribution", () => {
		const joinedAt = new Date("2025-06-01T12:00:00.000Z");
		const movies: UserMovie[] = [
			{
				id: "99",
				mediaType: "movie",
				title: "Ninety Nine",
				rating: 8.2,
				poster: "/99.jpg",
				seen: false,
				memberships: [{ listId: MY_MOVIES_LIST_ID, joinedAt }],
			},
		];
		const snapshot = buildPublishedListSnapshot(
			user(movies),
			MY_MOVIES_LIST_ID,
			"share-abc",
			"2025-06-02T00:00:00.000Z",
		);
		expect(snapshot.shareId).toBe("share-abc");
		expect(snapshot.ownerDisplayName).toBe("anna");
		expect(snapshot.sourceListName).toBe(MY_MOVIES_SEED_NAME);
		expect(snapshot.sourceListKind).toBe("system");
		expect(snapshot.sourceSystemListId).toBe(MY_MOVIES_LIST_ID);
		expect(snapshot.items).toEqual([
			{
				id: "99",
				mediaType: "movie",
				title: "Ninety Nine",
				poster: "/99.jpg",
				rating: 8.2,
			},
		]);
	});

	it("does not publish a collaborative pointer from local memberships", () => {
		expect(() =>
			buildPublishedListSnapshot(
				user([], [
					...defaultSystemLists(),
					{
						id: "local-shared",
						kind: "shared",
						sharedListId: "shared-1",
						name: "Together",
						renamable: false,
						createdAt: new Date(0),
					},
				]),
				"local-shared",
				"share-abc",
				"2025-06-02T00:00:00.000Z",
			),
		).toThrow(ShareListNotFoundError);
	});

	it("publishes a snapshot from shared list items", () => {
		const document = user([], [
			...defaultSystemLists(),
			{
				id: "local-shared",
				kind: "shared",
				sharedListId: "shared-1",
				name: "Together",
				renamable: false,
				createdAt: new Date(0),
			},
		]);
		const snapshot = buildPublishedCollaborativeListSnapshot(
			document,
			"local-shared",
			{
				name: "Team queue",
				items: [{ id: "42", mediaType: "movie", title: "Answer", poster: null, rating: 7, addedAt: "", addedByUid: "u" }],
			},
			"share-collab",
			"2025-06-02T00:00:00.000Z",
		);
		expect(snapshot.sourceListKind).toBe("custom");
		expect(snapshot.sourceListName).toBe("Team queue");
		expect(snapshot.items).toEqual([
			{ id: "42", mediaType: "movie", title: "Answer", poster: null, rating: 7 },
		]);
	});

	it("throws when the list id is missing", () => {
		expect(() =>
			buildPublishedListSnapshot(
				user([]),
				"no-such-list",
				"share-abc",
				"2025-06-02T00:00:00.000Z",
			),
		).toThrow(ShareListNotFoundError);
	});
});