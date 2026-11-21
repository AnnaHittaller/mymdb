export type SystemListId = "my-movies" | "watch-next";

/** @deprecated Legacy published snapshots. */
export type LegacySystemListId = "favorites";

export type UserList = {
	id: string;
	kind: "system" | "custom";
	name: string;
	renamable: boolean;
	createdAt: Date;
};

export type ListMembership = {
	listId: string;
	joinedAt: Date;
};
