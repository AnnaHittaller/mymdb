import type { UserMovie } from "../../types/movie";
import type { LibraryBackupFile, LibraryBackupListRef } from "../../types/libraryBackup";
import { LIBRARY_BACKUP_APP, LIBRARY_BACKUP_SCHEMA_VERSION } from "../../types/libraryBackup";
import { catalogKey, defaultMediaType } from "../../utils/catalogKey";
import {
	hasListMembership,
	joinedAtMillis,
	listsInDisplayOrder,
	membershipJoinedAt,
} from "../user-document/listHelpers";
import { migrateUserDocumentV2 } from "../user-document/migrateV2";
import { normalizeSeenKeys } from "../user-document/seenKeys";
import type { UserDocumentData } from "../user-document/types";
import { backupKeyForList } from "./listKeys";

function moviesInListSorted(movies: UserMovie[], listId: string): UserMovie[] {
	return movies
		.filter((movie) => hasListMembership(movie, listId))
		.sort(
			(a, b) =>
				joinedAtMillis({
					listId,
					joinedAt: membershipJoinedAt(b, listId) ?? new Date(0),
				})
				- joinedAtMillis({
					listId,
					joinedAt: membershipJoinedAt(a, listId) ?? new Date(0),
				}),
		);
}

function joinedAtIso(movie: UserMovie, listId: string): string {
	const joinedAt = membershipJoinedAt(movie, listId);
	if (joinedAt instanceof Date && !Number.isNaN(joinedAt.getTime())) {
		return joinedAt.toISOString();
	}
	return new Date(0).toISOString();
}

function seenKeysForExport(
	allSeen: string[],
	entries: LibraryBackupFile["entries"],
	selectedCount: number,
	totalLists: number,
): string[] {
	const fullLibrary = totalLists > 0 && selectedCount === totalLists;
	const seenOnly = selectedCount === 0;
	if (fullLibrary || seenOnly) {
		return allSeen;
	}
	const exported = new Set(entries.map((entry) => catalogKey(entry.id, entry.mediaType)));
	return allSeen.filter((key) => exported.has(key));
}

export function buildLibraryBackup(
	document: UserDocumentData,
	selectedListIds: readonly string[],
	includeSeen: boolean,
	exportedAt: string,
): LibraryBackupFile {
	const migrated = migrateUserDocumentV2(structuredClone(document));
	const selected = new Set(selectedListIds);
	const selectedLists = listsInDisplayOrder(migrated.lists).filter((list) => selected.has(list.id));
	const selectedIds = new Set(selectedLists.map((list) => list.id));

	const lists: LibraryBackupListRef[] = [];
	for (const list of selectedLists) {
		const key = backupKeyForList(list);
		if (!key) continue;
		const ref: LibraryBackupListRef = {
			key,
			kind: list.kind === "custom" ? "custom" : "system",
			name: list.name,
		};
		if (list.kind === "system") {
			if (key === "system:my-movies") ref.systemListId = "my-movies";
			if (key === "system:watch-next") ref.systemListId = "watch-next";
		}
		lists.push(ref);
	}

	const keyByListId = new Map(selectedLists.flatMap((list) => {
		const key = backupKeyForList(list);
		return key ? [[list.id, key] as const] : [];
	}));

	const entryOrder: string[] = [];
	const seenEntry = new Set<string>();
	const movieByKey = new Map<string, UserMovie>();
	for (const movie of migrated.movies) {
		movieByKey.set(catalogKey(movie.id, movie.mediaType), movie);
	}
	for (const list of selectedLists) {
		for (const movie of moviesInListSorted(migrated.movies, list.id)) {
			const key = catalogKey(movie.id, movie.mediaType);
			if (seenEntry.has(key)) continue;
			seenEntry.add(key);
			entryOrder.push(key);
		}
	}

	const listOrder = new Map(lists.map((list, index) => [list.key, index]));
	const entries = entryOrder.flatMap((key) => {
		const movie = movieByKey.get(key);
		if (!movie) return [];
		const memberships = movie.memberships
			.filter((membership) => selectedIds.has(membership.listId))
			.flatMap((membership) => {
				const listKey = keyByListId.get(membership.listId);
				if (!listKey) return [];
				return [{ listKey, joinedAt: joinedAtIso(movie, membership.listId) }];
			})
			.sort((a, b) => (listOrder.get(a.listKey) ?? 0) - (listOrder.get(b.listKey) ?? 0));
		if (memberships.length === 0) return [];
		return [
			{
				id: String(movie.id),
				mediaType: defaultMediaType(movie.mediaType),
				title: movie.title,
				poster: movie.poster || null,
				rating: movie.rating ?? null,
				memberships,
			},
		];
	});

	const file: LibraryBackupFile = {
		schemaVersion: LIBRARY_BACKUP_SCHEMA_VERSION,
		app: LIBRARY_BACKUP_APP,
		exportedAt,
		lists,
		entries,
	};
	if (includeSeen) {
		file.seenKeys = seenKeysForExport(
			normalizeSeenKeys(migrated.seenKeys),
			entries,
			selectedLists.length,
			migrated.lists.length,
		);
	}
	return file;
}
