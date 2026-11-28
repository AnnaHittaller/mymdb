import { describe, expect, it } from "vitest";
import { createUserDocument } from "../user-document/createUserDocument";
import { MY_MOVIES_LIST_ID } from "../user-document/listConstants";
import { createMemoryUserDocumentStore } from "../user-document/memoryStore";
import { DEFAULT_CATALOG_PREFS } from "../user-document/catalogPrefs";
import { defaultSystemLists, migrateUserDocumentV2 } from "../user-document/migrateV2";
import type { UserMovie } from "../../types/movie";
import {
	IMPORT_AS_NEW_LIST,
	importSharedListSnapshot,
	resolveImportTargetListId,
} from "./importSharedListSnapshot";
import type { PublishedListItem } from "../../types/share";

function baseUser() {
	return migrateUserDocumentV2({
		uid: "u1",
		username: "anna",
		email: "a@b.com",
		theme: "emerald",
		catalogPrefs: { ...DEFAULT_CATALOG_PREFS },
		lists: [
			...defaultSystemLists(),
			{
				id: "custom-1",
				kind: "custom",
				name: "Horror",
				renamable: true,
				createdAt: new Date(),
			},
		],
		movies: [
			{
				id: "1",
				mediaType: "movie",
				title: "Existing",
				rating: 7,
				poster: "",
				seen: false,
				memberships: [{ listId: MY_MOVIES_LIST_ID, joinedAt: new Date() }],
			} satisfies UserMovie,
		],
		seenKeys: ["movie:1"],
	});
}

const items: PublishedListItem[] = [
	{ id: "1", mediaType: "movie", title: "Existing", rating: 7, poster: "" },
	{ id: "2", mediaType: "movie", title: "New One", rating: 8, poster: "" },
	{ id: "3", mediaType: "tv", title: "Show", rating: 6, poster: "" },
];

function importDeps(doc: ReturnType<typeof createUserDocument>) {
	return {
		items,
		isInList: (listId: string, id: string, mediaType?: UserMovie["mediaType"]) =>
			doc.isInList(listId, id, mediaType),
		moviesInList: (listId: string) => doc.moviesInList(listId),
		toggleListMembership: (listId: string, payload: Parameters<typeof doc.toggleListMembership>[1]) =>
			doc.toggleListMembership(listId, payload),
		createList: (name: string) => doc.createList(name),
		lists: () => doc.lists(),
	};
}

describe("importSharedListSnapshot", () => {
	it("adds titles on other lists when importing into an existing custom list", async () => {
		const store = createMemoryUserDocumentStore(baseUser());
		const doc = createUserDocument(store);
		const result = await importSharedListSnapshot(
			"custom-1",
			{ duplicateCheck: "target_list" },
			importDeps(doc),
		);
		expect(result.added).toBe(3);
		expect(result.skippedDuplicates).toBe(0);
		expect(doc.moviesInList("custom-1").map((row) => row.id).sort()).toEqual(["1", "2", "3"]);
		expect(doc.seenKeys()).toEqual(["movie:1"]);
	});

	it("skips titles already on the target list without changing them", async () => {
		const store = createMemoryUserDocumentStore(
			migrateUserDocumentV2({
				...baseUser(),
				movies: [
					{
						id: "1",
						mediaType: "movie",
						title: "Existing",
						rating: 7,
						poster: "",
						seen: false,
						memberships: [
							{ listId: "custom-1", joinedAt: new Date() },
							{ listId: MY_MOVIES_LIST_ID, joinedAt: new Date() },
						],
					} satisfies UserMovie,
				],
			}),
		);
		const doc = createUserDocument(store);
		const result = await importSharedListSnapshot(
			"custom-1",
			{ duplicateCheck: "target_list" },
			importDeps(doc),
		);
		expect(result.added).toBe(2);
		expect(result.skippedDuplicates).toBe(1);
		expect(doc.moviesInList("custom-1").map((row) => row.id).sort()).toEqual(["1", "2", "3"]);
	});

	it("imports all snapshot titles into a new list even when they exist elsewhere", async () => {
		const store = createMemoryUserDocumentStore(baseUser());
		const doc = createUserDocument(store);
		const targetId = await resolveImportTargetListId(IMPORT_AS_NEW_LIST, "Shared picks", {
			createList: (name) => doc.createList(name),
			lists: () => doc.lists(),
		});
		const result = await importSharedListSnapshot(
			targetId,
			{ duplicateCheck: "none" },
			importDeps(doc),
		);
		expect(result.added).toBe(3);
		expect(result.skippedDuplicates).toBe(0);
		expect(doc.moviesInList(targetId).map((row) => row.id).sort()).toEqual(["1", "2", "3"]);
	});

	it("skips repeated items in the snapshot file", async () => {
		const store = createMemoryUserDocumentStore(baseUser());
		const doc = createUserDocument(store);
		const duplicateItems: PublishedListItem[] = [
			...items,
			{ id: "2", mediaType: "movie", title: "New One", rating: 8, poster: "" },
		];
		const result = await importSharedListSnapshot(
			"custom-1",
			{ duplicateCheck: "target_list" },
			{ ...importDeps(doc), items: duplicateItems },
		);
		expect(result.added).toBe(3);
		expect(result.skippedDuplicates).toBe(1);
	});

	it("creates a new list when importing as new", async () => {
		const store = createMemoryUserDocumentStore(baseUser());
		const doc = createUserDocument(store);
		const targetId = await resolveImportTargetListId(IMPORT_AS_NEW_LIST, "Shared picks", {
			createList: (name) => doc.createList(name),
			lists: () => doc.lists(),
		});
		expect(doc.listById(targetId)?.name).toBe("Shared picks");
	});
});