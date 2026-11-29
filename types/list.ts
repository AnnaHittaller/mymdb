export type SystemListId = "my-movies" | "watch-next";

/** @deprecated Legacy published snapshots. */
export type LegacySystemListId = "favorites";

type UserListBase = {
	id: string;
	name: string;
	createdAt: Date;
};

export type SystemUserList = UserListBase & {
	kind: "system";
	renamable: boolean;
};

export type CustomUserList = UserListBase & {
	kind: "custom";
	renamable: boolean;
};

/** Pointer to `sharedLists/{sharedListId}`. Titles live on that document, not in memberships. */
export type SharedUserList = UserListBase & {
	kind: "shared";
	sharedListId: string;
	renamable: false;
};

export type UserList = SystemUserList | CustomUserList | SharedUserList;

export type ListMembership = {
	listId: string;
	joinedAt: Date;
};
