import { describe, expect, it } from "vitest";
import { DEFAULT_CATALOG_PREFS } from "../user-document/catalogPrefs";
import { createMemoryUserDocumentStore } from "../user-document/memoryStore";
import { defaultSystemLists, migrateUserDocumentV2 } from "../user-document/migrateV2";
import {
	MAX_LIST_TITLES,
	MY_MOVIES_LIST_ID,
	MY_MOVIES_SEED_NAME,
	WATCH_NEXT_LIST_ID,
	WATCH_NEXT_SEED_NAME,
} from "../user-document/listConstants";
import type { UserList } from "../../types/list";
import type { UserMovie } from "../../types/movie";
import type { UserDocumentData } from "../user-document/types";
import { LIBRARY_BACKUP_MAX_FILE_BYTES } from "../../types/libraryBackup";
import type { SharedUserList } from "../../types/list";
import { sharedBackupKey } from "./listKeys";
import { applyLibraryImport } from "./applyLibraryImport";
import { buildLibraryBackup } from "./buildLibraryBackup";
import { LibraryBackupNotReadyError } from "./errors";
import { planLibraryImport, type LibraryImportSelection } from "./planLibraryImport";
import { parseLibraryBackup } from "./parseLibraryBackup";

const EXPORTED_AT = "2026-01-15T12:00:00.000Z";
const HORROR_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const HORROR_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const HORROR_C = "cccccccc-cccc-cccc-cccc-cccccccccccc";

function customList(id: string, name: string, createdAt = "2024-02-01T00:00:00.000Z"): UserList {
	return {
		id,
		kind: "custom",
		name,
		renamable: true,
		createdAt: new Date(createdAt),
	};
}

function movie(
	id: string,
	listIds: string[],
	overrides: Partial<UserMovie> = {},
): UserMovie {
	return {
		id,
		mediaType: "movie",
		title: `Title ${id}`,
		rating: 7,
		poster: `/${id}.jpg`,
		seen: false,
		memberships: listIds.map((listId) => ({
			listId,
			joinedAt: new Date("2024-06-01T00:00:00.000Z"),
		})),
		...overrides,
	};
}

function user(
	movies: UserMovie[] = [],
	lists: UserList[] = defaultSystemLists(),
	seenKeys?: string[],
): UserDocumentData {
	return migrateUserDocumentV2({
		uid: "user-1",
		username: "anna",
		email: "anna@example.com",
		theme: "emerald",
		catalogPrefs: { ...DEFAULT_CATALOG_PREFS },
		lists,
		movies,
		seenKeys,
	});
}

function selection(
	fileLists: { key: string }[],
	overrides: Partial<LibraryImportSelection> = {},
): LibraryImportSelection {
	return {
		selectedListKeys: fileLists.map((list) => list.key),
		includeSeen: false,
		modes: {},
		resolutions: {},
		...overrides,
	};
}

describe("buildLibraryBackup", () => {
	it("keeps an empty custom list and omits account fields", () => {
		const document = user([], [...defaultSystemLists(), customList(HORROR_A, "Horror")]);
		const file = buildLibraryBackup(document, [HORROR_A], false, EXPORTED_AT);
		expect(file.lists).toEqual([
			{ key: `custom:${HORROR_A}`, kind: "custom", name: "Horror" },
		]);
		expect(file.entries).toEqual([]);
		expect(file.seenKeys).toBeUndefined();
		expect(JSON.stringify(file)).not.toContain("anna@example.com");
		expect(JSON.stringify(file)).not.toContain("user-1");
	});

	it("exports every seen key when every list is selected", () => {
		const document = user(
			[movie("1", [MY_MOVIES_LIST_ID]), movie("2", [WATCH_NEXT_LIST_ID])],
			defaultSystemLists(),
			["movie:1", "movie:2", "tv:9"],
		);
		const file = buildLibraryBackup(
			document,
			[MY_MOVIES_LIST_ID, WATCH_NEXT_LIST_ID],
			true,
			EXPORTED_AT,
		);
		expect(file.seenKeys).toEqual(["movie:1", "movie:2", "tv:9"]);
		expect(file.entries.map((entry) => entry.id)).toEqual(["2", "1"]);
	});

	it("limits seen keys to exported titles on a partial export", () => {
		const document = user(
			[movie("1", [MY_MOVIES_LIST_ID]), movie("2", [WATCH_NEXT_LIST_ID])],
			defaultSystemLists(),
			["movie:1", "movie:2", "tv:9"],
		);
		const file = buildLibraryBackup(document, [MY_MOVIES_LIST_ID], true, EXPORTED_AT);
		expect(file.lists.map((list) => list.key)).toEqual(["system:my-movies"]);
		expect(file.entries.map((entry) => entry.id)).toEqual(["1"]);
		expect(file.seenKeys).toEqual(["movie:1"]);
	});

	it("exports every seen key when no list is selected", () => {
		const document = user([], defaultSystemLists(), ["movie:4", "tv:8"]);
		const file = buildLibraryBackup(document, [], true, EXPORTED_AT);
		expect(file.lists).toEqual([]);
		expect(file.entries).toEqual([]);
		expect(file.seenKeys).toEqual(["movie:4", "tv:8"]);
	});

	it("omits seenKeys when seen is not included", () => {
		const document = user([movie("1", [MY_MOVIES_LIST_ID])], defaultSystemLists(), ["movie:1"]);
		const file = buildLibraryBackup(document, [MY_MOVIES_LIST_ID, WATCH_NEXT_LIST_ID], false, EXPORTED_AT);
		expect(file.seenKeys).toBeUndefined();
	});
});

describe("parseLibraryBackup", () => {
	it("round-trips a built file", () => {
		const document = user([movie("5", [MY_MOVIES_LIST_ID])], defaultSystemLists(), ["movie:5"]);
		const file = buildLibraryBackup(document, [MY_MOVIES_LIST_ID], true, EXPORTED_AT);
		const parsed = parseLibraryBackup(JSON.stringify(file));
		expect(parsed.ok).toBe(true);
		if (parsed.ok) {
			expect(parsed.file.entries[0]?.id).toBe("5");
			expect(parsed.file.seenKeys).toEqual(["movie:5"]);
		}
	});

	it("rejects invalid json, the wrong app, and a newer schema", () => {
		const invalid = parseLibraryBackup("{");
		const base = buildLibraryBackup(user(), [MY_MOVIES_LIST_ID], false, EXPORTED_AT);
		const wrongApp = parseLibraryBackup(JSON.stringify({ ...base, app: "other" }));
		const newer = parseLibraryBackup(JSON.stringify({ ...base, schemaVersion: 2 }));
		expect(invalid.ok).toBe(false);
		expect(wrongApp.ok).toBe(false);
		expect(newer.ok).toBe(false);
		if (!invalid.ok) expect(invalid.code).toBe("invalid_json");
		if (!wrongApp.ok) expect(wrongApp.code).toBe("wrong_app");
		if (!newer.ok) expect(newer.code).toBe("unsupported_version");
	});

	it("rejects a file over the size cap", () => {
		const text = ` ${"x".repeat(LIBRARY_BACKUP_MAX_FILE_BYTES)}`;
		const parsed = parseLibraryBackup(text);
		expect(parsed.ok).toBe(false);
		if (!parsed.ok) expect(parsed.code).toBe("file_too_large");
	});

	it("rejects a list with more than 200 titles", () => {
		const entries = Array.from({ length: MAX_LIST_TITLES + 1 }, (_, index) => ({
			id: String(index + 1),
			mediaType: "movie",
			title: `T${index}`,
			poster: null,
			rating: 1,
			memberships: [{ listKey: "system:my-movies", joinedAt: EXPORTED_AT }],
		}));
		const parsed = parseLibraryBackup(
			JSON.stringify({
				schemaVersion: 1,
				app: "mymdb",
				exportedAt: EXPORTED_AT,
				lists: [{ key: "system:my-movies", kind: "system", systemListId: "my-movies", name: "My movies" }],
				entries,
			}),
		);
		expect(parsed.ok).toBe(false);
		if (!parsed.ok) expect(parsed.code).toBe("too_many_titles");
	});
});

describe("planLibraryImport and applyLibraryImport", () => {
	it("maps My movies by id and does not rename it", async () => {
		const lists = defaultSystemLists().map((list) =>
			list.id === MY_MOVIES_LIST_ID ? { ...list, name: "Shelf" } : list,
		);
		const local = user([movie("1", [MY_MOVIES_LIST_ID], { title: "Local" })], lists);
		const foreign = user([movie("2", [MY_MOVIES_LIST_ID], { title: "Backup" })]);
		const file = buildLibraryBackup(foreign, [MY_MOVIES_LIST_ID], false, EXPORTED_AT);
		file.lists[0]!.name = "Imported name";
		const store = createMemoryUserDocumentStore(local);
		await applyLibraryImport(store, file, {
			...selection(file.lists),
			modes: { "system:my-movies": "merge" },
		});
		const next = store.current()!;
		expect(next.lists.find((list) => list.id === MY_MOVIES_LIST_ID)?.name).toBe("Shelf");
		expect(next.movies.map((entry) => entry.id).sort()).toEqual(["1", "2"]);
	});

	it("does not rename Watch next from the backup", async () => {
		const local = user();
		const file = buildLibraryBackup(user([movie("3", [WATCH_NEXT_LIST_ID])]), [WATCH_NEXT_LIST_ID], false, EXPORTED_AT);
		file.lists[0]!.name = "Up next";
		const store = createMemoryUserDocumentStore(local);
		await applyLibraryImport(store, file, selection(file.lists));
		const next = store.current()!;
		expect(next.lists.find((list) => list.id === WATCH_NEXT_LIST_ID)?.name).toBe(WATCH_NEXT_SEED_NAME);
		expect(next.movies.map((entry) => entry.id)).toEqual(["3"]);
		expect(next.lists.find((list) => list.id === MY_MOVIES_LIST_ID)?.name).toBe(MY_MOVIES_SEED_NAME);
	});

	it("reuses the exported custom id and matches it after a rename", async () => {
		const source = user(
			[movie("7", [HORROR_A])],
			[...defaultSystemLists(), customList(HORROR_A, "Horror")],
		);
		const file = buildLibraryBackup(source, [HORROR_A], false, EXPORTED_AT);
		const store = createMemoryUserDocumentStore(user());
		await applyLibraryImport(store, file, selection(file.lists));
		expect(store.current()!.lists.some((list) => list.id === HORROR_A && list.name === "Horror")).toBe(true);

		await store.transact((current) => ({
			...current!,
			lists: current!.lists.map((list) => (list.id === HORROR_A ? { ...list, name: "Scary" } : list)),
		}));
		await applyLibraryImport(store, file, {
			...selection(file.lists),
			modes: { [`custom:${HORROR_A}`]: "merge" },
		});
		const custom = store.current()!.lists.filter((list) => list.kind === "custom");
		expect(custom).toHaveLength(1);
		expect(custom[0]?.name).toBe("Scary");
		expect(custom[0]?.id).toBe(HORROR_A);
	});

	it("does not pick a list when two custom lists share a trimmed name", async () => {
		const local = user([], [
			...defaultSystemLists(),
			customList(HORROR_A, "Horror"),
			customList(HORROR_B, "Horror", "2024-03-01T00:00:00.000Z"),
		]);
		const file = buildLibraryBackup(
			user([movie("4", [HORROR_C])], [...defaultSystemLists(), customList(HORROR_C, "Horror")]),
			[HORROR_C],
			false,
			EXPORTED_AT,
		);
		const plan = planLibraryImport(local, file, selection(file.lists));
		expect(plan.ready).toBe(false);
		expect(plan.lists[0]?.status).toBe("ambiguous");
		expect(plan.lists[0]?.candidates?.map((candidate) => candidate.id).sort()).toEqual([HORROR_A, HORROR_B]);

		const store = createMemoryUserDocumentStore(local);
		await expect(applyLibraryImport(store, file, selection(file.lists))).rejects.toBeInstanceOf(
			LibraryBackupNotReadyError,
		);
		expect(store.current()!.movies).toHaveLength(0);

		await applyLibraryImport(store, file, {
			...selection(file.lists),
			resolutions: { [`custom:${HORROR_C}`]: { type: "existing", listId: HORROR_B } },
		});
		expect(store.current()!.movies[0]?.memberships.map((membership) => membership.listId)).toEqual([HORROR_B]);
	});

	it("creates a new list when the trimmed name differs by case", async () => {
		const local = user([], [...defaultSystemLists(), customList(HORROR_A, "horror")]);
		const file = buildLibraryBackup(
			user([movie("4", [HORROR_C])], [...defaultSystemLists(), customList(HORROR_C, "Horror")]),
			[HORROR_C],
			false,
			EXPORTED_AT,
		);
		const store = createMemoryUserDocumentStore(local);
		await applyLibraryImport(store, file, selection(file.lists));
		const names = store.current()!.lists.filter((list) => list.kind === "custom").map((list) => list.name);
		expect(names.sort()).toEqual(["Horror", "horror"]);
	});

	it("merges onto another list without removing the existing membership", async () => {
		const local = user([movie("1", [MY_MOVIES_LIST_ID])]);
		const file = buildLibraryBackup(
			user([movie("1", [HORROR_A], { title: "From backup" })], [...defaultSystemLists(), customList(HORROR_A, "Horror")]),
			[HORROR_A],
			false,
			EXPORTED_AT,
		);
		const store = createMemoryUserDocumentStore(local);
		await applyLibraryImport(store, file, selection(file.lists));
		const saved = store.current()!.movies[0]!;
		expect(saved.title).toBe("From backup");
		expect(saved.memberships.map((membership) => membership.listId).sort()).toEqual([
			HORROR_A,
			MY_MOVIES_LIST_ID,
		]);
	});

	it("overwrite removes list-only titles and leaves seen keys in place", async () => {
		const local = user([movie("1", [MY_MOVIES_LIST_ID])], defaultSystemLists(), ["movie:1"]);
		const file = buildLibraryBackup(user([movie("2", [MY_MOVIES_LIST_ID])]), [MY_MOVIES_LIST_ID], false, EXPORTED_AT);
		const store = createMemoryUserDocumentStore(local);
		const result = await applyLibraryImport(store, file, {
			...selection(file.lists),
			modes: { "system:my-movies": "overwrite" },
		});
		expect(result.removed).toBe(1);
		expect(result.seenAdded).toBe(0);
		const next = store.current()!;
		expect(next.movies.map((entry) => entry.id)).toEqual(["2"]);
		expect(next.seenKeys).toEqual(["movie:1"]);
	});

	it("unions seen keys only when seen is selected", async () => {
		const local = user([], defaultSystemLists(), ["movie:1"]);
		const file = buildLibraryBackup(user([], defaultSystemLists(), ["movie:9"]), [], true, EXPORTED_AT);
		const store = createMemoryUserDocumentStore(local);
		await applyLibraryImport(store, file, selection([], { includeSeen: false, selectedListKeys: [] }));
		expect(store.current()!.seenKeys).toEqual(["movie:1"]);
		await applyLibraryImport(store, file, selection([], { includeSeen: true, selectedListKeys: [] }));
		expect(store.current()!.seenKeys).toEqual(["movie:1", "movie:9"]);
	});

	it("reports titles skipped because the list is full", () => {
		const movies = Array.from({ length: MAX_LIST_TITLES }, (_, index) =>
			movie(String(index + 1), [MY_MOVIES_LIST_ID]),
		);
		const local = user(movies);
		const file = buildLibraryBackup(user([movie("999", [MY_MOVIES_LIST_ID])]), [MY_MOVIES_LIST_ID], false, EXPORTED_AT);
		const plan = planLibraryImport(local, file, {
			...selection(file.lists),
			modes: { "system:my-movies": "merge" },
		});
		expect(plan.skippedCap).toBe(1);
		expect(plan.added).toBe(0);
		expect(plan.exceedsDocumentLimit).toBe(false);
	});

	it("applies against the document passed into transact", async () => {
		const local = user([movie("1", [MY_MOVIES_LIST_ID], { title: "Local" })]);
		const file = buildLibraryBackup(user([movie("2", [MY_MOVIES_LIST_ID])]), [MY_MOVIES_LIST_ID], false, EXPORTED_AT);
		const store = createMemoryUserDocumentStore(local);
		const inner = store.transact.bind(store);
		store.transact = (update) =>
			inner((current) => {
				const concurrent = movie("3", [WATCH_NEXT_LIST_ID], { title: "Concurrent" });
				return update({
					...current!,
					movies: [...current!.movies, concurrent],
				});
			});
		await applyLibraryImport(store, file, {
			...selection(file.lists),
			modes: { "system:my-movies": "merge" },
		});
		expect(store.current()!.movies.map((entry) => entry.id).sort()).toEqual(["1", "2", "3"]);
	});
});

function sharedList(id: string, sharedListId: string, name: string): SharedUserList {
	return {
		id,
		kind: "shared",
		sharedListId,
		name,
		renamable: false,
		createdAt: new Date("2024-03-01T00:00:00.000Z"),
	};
}

describe("collaborative library backup", () => {
	const SHARED = "708bc27f-abc4-4219-aeee-9ad9b8f34f18";
	const LOCAL = "local-collab";

	it("exports owner titles and editor reference-only rows", () => {
		const document = user([], [...defaultSystemLists(), sharedList(LOCAL, SHARED, "Team picks")]);
		const file = buildLibraryBackup(document, [LOCAL], false, EXPORTED_AT, {
			viewerUid: "owner",
			bySharedListId: new Map([
				[
					SHARED,
					{
						ownerUid: "owner",
						items: [
							{ id: "1", mediaType: "movie", title: "One", poster: null, rating: 1, addedAt: EXPORTED_AT, addedByUid: "owner" },
						],
					},
				],
			]),
		});
		expect(file.lists).toEqual([
			{
				key: sharedBackupKey(SHARED),
				kind: "collaborative",
				name: "Team picks",
				sharedListId: SHARED,
				role: "owner",
			},
		]);
		expect(file.entries).toHaveLength(1);
		expect(file.entries[0]?.memberships[0]?.listKey).toBe(sharedBackupKey(SHARED));

		const editorFile = buildLibraryBackup(document, [LOCAL], false, EXPORTED_AT, {
			viewerUid: "editor",
			bySharedListId: new Map([
				[SHARED, { ownerUid: "owner", items: [{ id: "1", mediaType: "movie", title: "One", poster: null, rating: 1, addedAt: EXPORTED_AT, addedByUid: "owner" }] }],
			]),
		});
		expect(editorFile.lists[0]).toMatchObject({ role: "editor" });
		expect(editorFile.entries).toHaveLength(0);
	});

	it("forks owner payloads and restores pointers on import", () => {
		const local = user([], [...defaultSystemLists()]);
		const file: ReturnType<typeof buildLibraryBackup> = {
			schemaVersion: 1,
			app: "mymdb",
			exportedAt: EXPORTED_AT,
			lists: [
				{
					key: sharedBackupKey(SHARED),
					kind: "collaborative",
					name: "Team picks",
					sharedListId: SHARED,
					role: "owner",
				},
			],
			entries: [
				{
					id: "99",
					mediaType: "movie",
					title: "Fork me",
					poster: null,
					rating: 5,
					memberships: [{ listKey: sharedBackupKey(SHARED), joinedAt: EXPORTED_AT }],
				},
			],
		};
		const plan = planLibraryImport(local, file, {
			selectedListKeys: [sharedBackupKey(SHARED)],
			includeSeen: false,
			modes: {},
			resolutions: {},
		}, {
			viewerUid: "owner",
			memberUidsBySharedListId: new Map([[SHARED, ["owner"]]]),
		});
		expect(plan.listsCreated).toBe(1);
		expect(plan.added).toBe(1);
		expect(plan.lists[0]?.collaborativeForked).toBe(true);
		expect(plan.lists[0]?.collaborativePointerLost).toBe(false);

		const pointerOnly = planLibraryImport(local, file, {
			selectedListKeys: [sharedBackupKey(SHARED)],
			includeSeen: false,
			modes: {},
			resolutions: {},
		}, {
			viewerUid: "kicked",
			memberUidsBySharedListId: new Map([[SHARED, ["owner"]]]),
		});
		expect(pointerOnly.lists[0]?.collaborativePointerLost).toBe(true);
		expect(pointerOnly.listsCreated).toBe(1);
	});
});
