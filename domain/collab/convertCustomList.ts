import type { SharedListDocument, SharedListItem } from "../../types/collab";
import { SHARED_LIST_SCHEMA_VERSION } from "../../types/collab";
import type { UserList } from "../../types/list";
import type { UserMovie } from "../../types/movie";
import { defaultMediaType } from "../../utils/catalogKey";
import { ListCapError, MAX_LIST_TITLES } from "../user-document/listConstants";
import { hasListMembership, membershipJoinedAt } from "../user-document/listHelpers";
import { NotConvertibleListError } from "./errors";

export type ConvertCustomListResult = {
	sharedList: SharedListDocument;
	lists: UserList[];
	movies: UserMovie[];
};

/**
 * One-way: copy the private list's titles onto a new shared document and
 * replace the user's list row with a pointer. Memberships for that list
 * are removed. Movie rows stay so the owner's library still knows the titles.
 * Item order is newest membership first, matching the list page.
 */
export function convertCustomListToShared(input: {
	lists: readonly UserList[];
	movies: readonly UserMovie[];
	listId: string;
	ownerUid: string;
	ownerDisplayName: string;
	sharedListId: string;
	now: Date;
}): ConvertCustomListResult {
	const list = input.lists.find((entry) => entry.id === input.listId);
	if (!list) throw new NotConvertibleListError("missing");
	if (list.kind !== "custom") throw new NotConvertibleListError("not_custom");

	const sharedListId = input.sharedListId.trim();
	const ownerUid = input.ownerUid.trim();
	if (!sharedListId) throw new Error("Invalid shared list id");
	if (!ownerUid) throw new Error("Invalid owner id");
	if (input.lists.some((entry) => entry.kind === "shared" && entry.sharedListId === sharedListId)) {
		throw new Error("Shared list already linked");
	}

	const ranked = input.movies.flatMap((movie, index) => {
		if (!hasListMembership(movie, input.listId)) return [];
		const joinedAt = membershipJoinedAt(movie, input.listId);
		return [{ movie, index, joinedAt: joinedAt ?? new Date(0) }];
	});
	ranked.sort((a, b) => {
		const delta = b.joinedAt.getTime() - a.joinedAt.getTime();
		return delta !== 0 ? delta : a.index - b.index;
	});
	if (ranked.length > MAX_LIST_TITLES) {
		throw new ListCapError(input.listId);
	}

	const createdAt = input.now.toISOString();
	const displayName = input.ownerDisplayName.trim() || "MyMDb user";
	const items: SharedListItem[] = ranked.map(({ movie, joinedAt }) => ({
		id: String(movie.id),
		mediaType: defaultMediaType(movie.mediaType),
		title: movie.title,
		poster: movie.poster || null,
		rating: movie.rating ?? null,
		addedAt: joinedAt.toISOString(),
		addedByUid: ownerUid,
	}));

	const pointer: UserList = {
		kind: "shared",
		id: list.id,
		sharedListId,
		name: list.name,
		renamable: false,
		createdAt: list.createdAt,
	};

	return {
		sharedList: {
			schemaVersion: SHARED_LIST_SCHEMA_VERSION,
			name: list.name,
			ownerUid,
			memberUids: [ownerUid],
			members: {
				[ownerUid]: {
					displayName,
					role: "owner",
					joinedAt: createdAt,
				},
			},
			items,
			inviteTokenHash: null,
			activity: [],
			createdAt,
			updatedAt: createdAt,
		},
		lists: input.lists.map((entry) => (entry.id === list.id ? pointer : entry)),
		movies: input.movies.map((movie) => {
			if (!hasListMembership(movie, input.listId)) return movie;
			return {
				...movie,
				memberships: movie.memberships.filter((membership) => membership.listId !== input.listId),
			};
		}),
	};
}
