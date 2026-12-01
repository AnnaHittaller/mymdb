import type { PublishedListItem } from "../../types/share";
import type { LibraryBackupCollaborativeListRef, LibraryBackupEntry, LibraryBackupListRef } from "../../types/libraryBackup";
import type { SharedListItem } from "../../types/collab";

export type LibraryBackupCollaborativeContext = {
	viewerUid: string;
	/** Live `sharedLists` snapshot for each selected collaborative list. */
	bySharedListId: ReadonlyMap<string, { ownerUid: string; items: readonly SharedListItem[] }>;
};

export type LibraryImportCollaborativeContext = {
	viewerUid: string;
	memberUidsBySharedListId: ReadonlyMap<string, readonly string[] | null>;
};

export function isCollaborativeListRef(
	list: LibraryBackupListRef,
): list is LibraryBackupCollaborativeListRef {
	return list.kind === "collaborative";
}

export function collaborativeListRef(
	name: string,
	sharedListId: string,
	role: "owner" | "editor",
): LibraryBackupCollaborativeListRef {
	return {
		key: `shared:${sharedListId}`,
		kind: "collaborative",
		name,
		sharedListId,
		role,
	};
}

export function entriesFromSharedItems(
	listKey: string,
	items: readonly SharedListItem[],
): LibraryBackupEntry[] {
	return items.map((item, index) => ({
		id: String(item.id),
		mediaType: item.mediaType,
		title: item.title,
		poster: item.poster ?? null,
		rating: item.rating ?? null,
		memberships: [
			{
				listKey,
				joinedAt: new Date(Date.now() - index).toISOString(),
			},
		],
	}));
}

export function publishedItemsFromBackupEntries(entries: readonly LibraryBackupEntry[]): PublishedListItem[] {
	return entries.map((entry) => ({
		id: entry.id,
		mediaType: entry.mediaType,
		title: entry.title,
		poster: entry.poster,
		rating: entry.rating,
	}));
}