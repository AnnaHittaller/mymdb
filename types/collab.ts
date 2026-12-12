import type { MediaType } from "./catalog";
import type { PublishedListItem } from "./share";

export const SHARED_LISTS_COLLECTION = "sharedLists";

export const SHARED_LIST_SCHEMA_VERSION = 1 as const;

/** Owner plus five editors. */
export const MAX_SHARED_LIST_MEMBERS = 6;

/** Events kept on the shared document. The list page shows a shorter slice. */
export const SHARED_LIST_ACTIVITY_STORE_LIMIT = 50;

export const SHARED_LIST_ACTIVITY_UI_LIMIT = 10;

export type SharedListRole = "owner" | "editor";

export type SharedListMember = {
	displayName: string;
	role: SharedListRole;
	joinedAt: string;
};

export type SharedListItem = PublishedListItem & {
	addedAt: string;
	addedByUid: string;
};

type SharedListActivityBase = {
	at: string;
	actorUid: string;
	actorDisplayName: string;
};

export type SharedListActivityEvent =
	| (SharedListActivityBase & {
			type: "item_added" | "item_removed";
			itemId: string;
			itemTitle: string;
			/** Preferred for localization; omitted on older stored events. */
			itemMediaType?: MediaType;
	  })
	| (SharedListActivityBase & {
			type: "title_renamed";
			oldName: string;
			newName: string;
	  })
	| (SharedListActivityBase & {
			type: "member_joined" | "member_left" | "member_removed";
			targetUid: string;
			targetDisplayName: string;
	  })
	| (SharedListActivityBase & {
			type: "ownership_transferred";
			fromUid: string;
			toUid: string;
			fromDisplayName: string;
			toDisplayName: string;
	  })
	| (SharedListActivityBase & {
			type: "invite_rotated" | "list_deleted";
	  });

/** Mutation response. The invite hash stays on the stored document and is never returned. */
export type CollaborativeListView = Omit<SharedListDocument, "inviteTokenHash"> & {
	sharedListId: string;
};

export type SharedListDocument = {
	schemaVersion: typeof SHARED_LIST_SCHEMA_VERSION;
	name: string;
	ownerUid: string;
	memberUids: string[];
	members: Record<string, SharedListMember>;
	items: SharedListItem[];
	inviteTokenHash: string | null;
	activity: SharedListActivityEvent[];
	createdAt: string;
	updatedAt: string;
};
