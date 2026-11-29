import type { SystemListId } from "./list";
import type { PublishedListItem } from "./share";

export const LIBRARY_BACKUP_SCHEMA_VERSION = 1 as const;
export const LIBRARY_BACKUP_APP = "mymdb" as const;

/** Reject files larger than this before parse. Firestore user documents cap at 1 MiB. */
export const LIBRARY_BACKUP_MAX_FILE_BYTES = 900 * 1024;

/** Same ceiling the user document write has to stay under. */
export const USER_DOCUMENT_MAX_BYTES = 1_048_576;

export type LibraryBackupCollaborativeListRef = {
	/** Stable import key — `shared:{sharedListId}` */
	key: string;
	kind: "collaborative";
	name: string;
	sharedListId: string;
	/** Owner exports include titles; editor exports are reference-only in `entries`. */
	role: "owner" | "editor";
};

export type LibraryBackupListRef =
	| {
			key: string;
			kind: "system";
			systemListId: SystemListId;
			name: string;
		}
	| {
			key: string;
			kind: "custom";
			name: string;
		}
	| LibraryBackupCollaborativeListRef;

export type LibraryBackupMembership = {
	listKey: string;
	joinedAt: string;
};

export type LibraryBackupEntry = PublishedListItem & {
	memberships: LibraryBackupMembership[];
};

export type LibraryBackupFile = {
	schemaVersion: typeof LIBRARY_BACKUP_SCHEMA_VERSION;
	app: typeof LIBRARY_BACKUP_APP;
	exportedAt: string;
	lists: LibraryBackupListRef[];
	entries: LibraryBackupEntry[];
	seenKeys?: string[];
};
