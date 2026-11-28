import type { UserList } from "../../types/list";
import type { UserMovie } from "../../types/movie";
import type { LibraryBackupEntry, LibraryBackupFile, LibraryBackupListRef } from "../../types/libraryBackup";
import { USER_DOCUMENT_MAX_BYTES } from "../../types/libraryBackup";
import { catalogKey, defaultMediaType } from "../../utils/catalogKey";
import { importListNameFromSnapshot } from "../share/importSharedListSnapshot";
import { entryKey } from "../user-document/listHelpers";
import { MAX_CUSTOM_LISTS, MAX_LIST_TITLES } from "../user-document/listConstants";
import { migrateUserDocumentV2 } from "../user-document/migrateV2";
import { normalizeSeenKeys } from "../user-document/seenKeys";
import type { UserDocumentData } from "../user-document/types";
import { customIdFromBackupKey } from "./listKeys";

export type LibraryImportMode = "merge" | "overwrite";

export type LibraryImportResolution =
	| { type: "existing"; listId: string }
	| { type: "create" };

export type LibraryImportSelection = {
	selectedListKeys: readonly string[];
	includeSeen: boolean;
	modes: Readonly<Record<string, LibraryImportMode>>;
	resolutions: Readonly<Record<string, LibraryImportResolution>>;
};

export type LibraryImportListPlan = {
	listKey: string;
	backupName: string;
	kind: "system" | "custom";
	status: "existing" | "create" | "ambiguous" | "blocked";
	localListId?: string;
	localName?: string;
	exportedListId?: string;
	candidates?: { id: string; name: string }[];
	blockReason?: "custom_cap";
	mode: LibraryImportMode;
	add: number;
	remove: number;
	unchanged: number;
	skippedCap: number;
};

export type LibraryImportPlan = {
	lists: LibraryImportListPlan[];
	added: number;
	removed: number;
	unchanged: number;
	skippedCap: number;
	listsCreated: number;
	seenAdded: number;
	includeSeen: boolean;
	exceedsDocumentLimit: boolean;
	ready: boolean;
};

export type LibraryImportResult = Pick<
	LibraryImportPlan,
	"added" | "removed" | "unchanged" | "skippedCap" | "listsCreated" | "seenAdded"
>;

function modeFor(selection: LibraryImportSelection, listKey: string): LibraryImportMode {
	return selection.modes[listKey] ?? "merge";
}

function nameMatches(lists: UserList[], name: string): UserList[] {
	const trimmed = name.trim();
	return lists.filter((list) => list.kind === "custom" && list.name.trim() === trimmed);
}

function entriesForList(file: LibraryBackupFile, listKey: string): LibraryBackupEntry[] {
	return file.entries.filter((entry) => entry.memberships.some((membership) => membership.listKey === listKey));
}

function joinedAtFor(entry: LibraryBackupEntry, listKey: string): Date {
	const raw = entry.memberships.find((membership) => membership.listKey === listKey)?.joinedAt;
	if (!raw) return new Date(0);
	const parsed = new Date(raw);
	return Number.isNaN(parsed.getTime()) ? new Date(0) : parsed;
}

function countOnList(movies: UserMovie[], listId: string): number {
	return movies.filter((movie) => movie.memberships.some((membership) => membership.listId === listId)).length;
}

function assignMembership(
	movies: UserMovie[],
	listId: string,
	listKey: string,
	entry: LibraryBackupEntry,
): UserMovie[] {
	const key = catalogKey(entry.id, entry.mediaType);
	const joinedAt = joinedAtFor(entry, listKey);
	return movies.map((movie) => {
		if (entryKey(movie) !== key) return movie;
		const memberships = movie.memberships.filter((membership) => membership.listId !== listId);
		return { ...movie, memberships: [...memberships, { listId, joinedAt }] };
	});
}

function upsertCatalog(movies: UserMovie[], entry: LibraryBackupEntry): UserMovie[] {
	const key = catalogKey(entry.id, entry.mediaType);
	const index = movies.findIndex((movie) => entryKey(movie) === key);
	if (index >= 0) {
		const existing = movies[index]!;
		const next = movies.slice();
		next[index] = {
			...existing,
			title: entry.title,
			rating: entry.rating ?? 0,
			poster: entry.poster ?? "",
			mediaType: defaultMediaType(entry.mediaType),
		};
		return next;
	}
	return [
		...movies,
		{
			id: entry.id,
			mediaType: defaultMediaType(entry.mediaType),
			title: entry.title,
			rating: entry.rating ?? 0,
			poster: entry.poster ?? "",
			seen: false,
			memberships: [],
		},
	];
}

function stripMembership(movies: UserMovie[], listId: string, catalog: string): UserMovie[] {
	const next: UserMovie[] = [];
	for (const movie of movies) {
		if (entryKey(movie) !== catalog) {
			next.push(movie);
			continue;
		}
		const memberships = movie.memberships.filter((membership) => membership.listId !== listId);
		if (memberships.length > 0) {
			next.push({ ...movie, memberships });
		}
	}
	return next;
}

function keysOnList(movies: UserMovie[], listId: string): Set<string> {
	const keys = new Set<string>();
	for (const movie of movies) {
		if (movie.memberships.some((membership) => membership.listId === listId)) {
			keys.add(entryKey(movie));
		}
	}
	return keys;
}

function applyListTitles(
	movies: UserMovie[],
	listId: string,
	listKey: string,
	backupEntries: LibraryBackupEntry[],
	mode: LibraryImportMode,
): { movies: UserMovie[]; add: number; remove: number; unchanged: number; skippedCap: number } {
	const localKeys = keysOnList(movies, listId);
	const backupKeySet = new Set(backupEntries.map((entry) => catalogKey(entry.id, entry.mediaType)));
	let add = 0;
	let remove = 0;
	let unchanged = 0;
	let skippedCap = 0;
	let next = movies;

	if (mode === "overwrite") {
		for (const key of localKeys) {
			if (backupKeySet.has(key)) continue;
			next = stripMembership(next, listId, key);
			remove += 1;
		}
	}

	for (const entry of backupEntries) {
		const key = catalogKey(entry.id, entry.mediaType);
		if (localKeys.has(key)) {
			unchanged += 1;
			next = upsertCatalog(next, entry);
			if (mode === "overwrite") {
				next = assignMembership(next, listId, listKey, entry);
			}
			continue;
		}
		if (countOnList(next, listId) >= MAX_LIST_TITLES) {
			skippedCap += 1;
			continue;
		}
		next = upsertCatalog(next, entry);
		next = assignMembership(next, listId, listKey, entry);
		add += 1;
	}

	return { movies: next, add, remove, unchanged, skippedCap };
}

function emptyCounts() {
	return { add: 0, remove: 0, unchanged: 0, skippedCap: 0 };
}

export function userDocumentByteSize(document: UserDocumentData): number {
	return new TextEncoder().encode(JSON.stringify(document)).length;
}

export function projectLibraryImport(
	document: UserDocumentData,
	file: LibraryBackupFile,
	selection: LibraryImportSelection,
): { document: UserDocumentData; plan: LibraryImportPlan } {
	const migrated = migrateUserDocumentV2(structuredClone(document));
	let lists = migrated.lists.map((list) => ({ ...list }));
	let movies = migrated.movies.map((movie) => ({
		...movie,
		memberships: movie.memberships.map((membership) => ({ ...membership })),
	}));
	const selected = new Set(selection.selectedListKeys);
	const plans: LibraryImportListPlan[] = [];
	let listsCreated = 0;
	let ready = true;
	let createdStamp = Date.now();

	for (const listRef of file.lists) {
		if (!selected.has(listRef.key)) continue;
		const applied = applyOneList(listRef, file, selection, lists, movies, createdStamp);
		lists = applied.lists;
		movies = applied.movies;
		createdStamp = applied.createdStamp;
		listsCreated += applied.created ? 1 : 0;
		if (!applied.ready) ready = false;
		plans.push(applied.plan);
	}

	const seenBefore = normalizeSeenKeys(migrated.seenKeys);
	const includeSeen = selection.includeSeen && file.seenKeys !== undefined;
	const seenKeys = includeSeen
		? normalizeSeenKeys([...seenBefore, ...(file.seenKeys ?? [])])
		: seenBefore;
	const seenBeforeSet = new Set(seenBefore);
	const seenAdded = seenKeys.filter((key) => !seenBeforeSet.has(key)).length;

	const nextDocument: UserDocumentData = {
		...migrated,
		lists,
		movies,
		seenKeys,
	};
	const totals = plans.reduce(
		(sum, plan) => ({
			added: sum.added + plan.add,
			removed: sum.removed + plan.remove,
			unchanged: sum.unchanged + plan.unchanged,
			skippedCap: sum.skippedCap + plan.skippedCap,
		}),
		{ added: 0, removed: 0, unchanged: 0, skippedCap: 0 },
	);

	return {
		document: nextDocument,
		plan: {
			lists: plans,
			...totals,
			listsCreated,
			seenAdded,
			includeSeen,
			exceedsDocumentLimit: userDocumentByteSize(nextDocument) > USER_DOCUMENT_MAX_BYTES,
			ready,
		},
	};
}

function applyOneList(
	listRef: LibraryBackupListRef,
	file: LibraryBackupFile,
	selection: LibraryImportSelection,
	lists: UserList[],
	movies: UserMovie[],
	createdStamp: number,
): {
	lists: UserList[];
	movies: UserMovie[];
	plan: LibraryImportListPlan;
	created: boolean;
	ready: boolean;
	createdStamp: number;
} {
	const mode = modeFor(selection, listRef.key);
	const backupEntries = entriesForList(file, listRef.key);
	const base = {
		listKey: listRef.key,
		backupName: listRef.name,
		kind: listRef.kind,
		mode,
	};

	if (listRef.kind === "system" && listRef.systemListId) {
		const local = lists.find((list) => list.id === listRef.systemListId);
		if (!local) {
			return {
				lists,
				movies,
				created: false,
				ready: false,
				createdStamp,
				plan: { ...base, status: "blocked", ...emptyCounts() },
			};
		}
		const applied = applyListTitles(movies, local.id, listRef.key, backupEntries, mode);
		return {
			lists,
			movies: applied.movies,
			created: false,
			ready: true,
			createdStamp,
			plan: {
				...base,
				status: "existing",
				localListId: local.id,
				localName: local.name,
				add: applied.add,
				remove: applied.remove,
				unchanged: applied.unchanged,
				skippedCap: applied.skippedCap,
			},
		};
	}

	const exportedListId = customIdFromBackupKey(listRef.key);
	if (!exportedListId) {
		return {
			lists,
			movies,
			created: false,
			ready: false,
			createdStamp,
			plan: { ...base, kind: "custom", status: "blocked", ...emptyCounts() },
		};
	}

	const byId = lists.find((list) => list.kind === "custom" && list.id === exportedListId);
	if (byId) {
		const applied = applyListTitles(movies, byId.id, listRef.key, backupEntries, mode);
		return {
			lists,
			movies: applied.movies,
			created: false,
			ready: true,
			createdStamp,
			plan: {
				...base,
				kind: "custom",
				status: "existing",
				localListId: byId.id,
				localName: byId.name,
				exportedListId,
				add: applied.add,
				remove: applied.remove,
				unchanged: applied.unchanged,
				skippedCap: applied.skippedCap,
			},
		};
	}

	const matches = nameMatches(lists, listRef.name);
	if (matches.length > 1) {
		const choice = selection.resolutions[listRef.key];
		if (choice?.type === "existing" && matches.some((list) => list.id === choice.listId)) {
			const applied = applyListTitles(movies, choice.listId, listRef.key, backupEntries, mode);
			const local = matches.find((list) => list.id === choice.listId);
			return {
				lists,
				movies: applied.movies,
				created: false,
				ready: true,
				createdStamp,
				plan: {
					...base,
					kind: "custom",
					status: "existing",
					localListId: choice.listId,
					localName: local?.name ?? listRef.name,
					exportedListId,
					candidates: matches.map((list) => ({ id: list.id, name: list.name })),
					add: applied.add,
					remove: applied.remove,
					unchanged: applied.unchanged,
					skippedCap: applied.skippedCap,
				},
			};
		}
		if (choice?.type === "create") {
			return createCustomList(
				listRef,
				exportedListId,
				backupEntries,
				lists,
				movies,
				mode,
				createdStamp,
				matches.map((list) => ({ id: list.id, name: list.name })),
			);
		}
		return {
			lists,
			movies,
			created: false,
			ready: false,
			createdStamp,
			plan: {
				...base,
				kind: "custom",
				status: "ambiguous",
				exportedListId,
				candidates: matches.map((list) => ({ id: list.id, name: list.name })),
				...emptyCounts(),
			},
		};
	}

	if (matches.length === 1) {
		const local = matches[0]!;
		const applied = applyListTitles(movies, local.id, listRef.key, backupEntries, mode);
		return {
			lists,
			movies: applied.movies,
			created: false,
			ready: true,
			createdStamp,
			plan: {
				...base,
				kind: "custom",
				status: "existing",
				localListId: local.id,
				localName: local.name,
				exportedListId,
				add: applied.add,
				remove: applied.remove,
				unchanged: applied.unchanged,
				skippedCap: applied.skippedCap,
			},
		};
	}

	return createCustomList(listRef, exportedListId, backupEntries, lists, movies, mode, createdStamp);
}

function createCustomList(
	listRef: LibraryBackupListRef,
	exportedListId: string,
	backupEntries: LibraryBackupEntry[],
	lists: UserList[],
	movies: UserMovie[],
	mode: LibraryImportMode,
	createdStamp: number,
	candidates?: { id: string; name: string }[],
): {
	lists: UserList[];
	movies: UserMovie[];
	plan: LibraryImportListPlan;
	created: boolean;
	ready: boolean;
	createdStamp: number;
} {
	const customCount = lists.filter((list) => list.kind === "custom").length;
	if (customCount >= MAX_CUSTOM_LISTS) {
		return {
			lists,
			movies,
			created: false,
			ready: true,
			createdStamp,
			plan: {
				listKey: listRef.key,
				backupName: listRef.name,
				kind: "custom",
				status: "blocked",
				blockReason: "custom_cap",
				exportedListId,
				mode,
				...(candidates ? { candidates } : {}),
				...emptyCounts(),
			},
		};
	}
	const createdAt = new Date(createdStamp);
	const list: UserList = {
		id: exportedListId,
		kind: "custom",
		name: importListNameFromSnapshot(listRef.name),
		renamable: true,
		createdAt,
	};
	const applied = applyListTitles(movies, list.id, listRef.key, backupEntries, "merge");
	return {
		lists: [...lists, list],
		movies: applied.movies,
		created: true,
		ready: true,
		createdStamp: createdStamp + 1,
		plan: {
			listKey: listRef.key,
			backupName: listRef.name,
			kind: "custom",
			status: "create",
			localListId: list.id,
			localName: list.name,
			exportedListId,
			mode: "merge",
			...(candidates ? { candidates } : {}),
			add: applied.add,
			remove: applied.remove,
			unchanged: applied.unchanged,
			skippedCap: applied.skippedCap,
		},
	};
}

export function planLibraryImport(
	document: UserDocumentData,
	file: LibraryBackupFile,
	selection: LibraryImportSelection,
): LibraryImportPlan {
	return projectLibraryImport(document, file, selection).plan;
}
