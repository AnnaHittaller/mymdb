import type { MediaType } from "../../types/catalog";
import type {
	CollaborativeListView,
	SharedListDocument,
	SharedListItem,
	SharedListRole,
} from "../../types/collab";
import type { UserList } from "../../types/list";
import type { UserMovie } from "../../types/movie";
import { catalogKey, defaultMediaType } from "../../utils/catalogKey";
import { ListCountCapError } from "../user-document/listConstants";
import { entryKey, hasCustomListRoom } from "../user-document/listHelpers";

export function collabDisplayName(username: string | undefined): string {
	const trimmed = username?.trim() ?? "";
	return trimmed || "MyMDb user";
}

export function toCollaborativeListView(
	sharedListId: string,
	document: SharedListDocument,
): CollaborativeListView {
	return {
		sharedListId,
		schemaVersion: document.schemaVersion,
		name: document.name,
		ownerUid: document.ownerUid,
		memberUids: document.memberUids,
		members: document.members,
		items: document.items,
		activity: document.activity,
		createdAt: document.createdAt,
		updatedAt: document.updatedAt,
	};
}

export type SharedMemberView = {
	uid: string;
	displayName: string;
	role: SharedListRole;
	joinedAt: string;
};

/** Owner first, then editors by join time — for `UAvatarGroup`. */
export function sharedMembersInDisplayOrder(view: Pick<CollaborativeListView, "ownerUid" | "memberUids" | "members">): SharedMemberView[] {
	return view.memberUids
		.map((uid) => {
			const member = view.members[uid];
			return {
				uid,
				displayName: collabDisplayName(member?.displayName),
				role: member?.role ?? (uid === view.ownerUid ? "owner" : "editor"),
				joinedAt: member?.joinedAt ?? "",
			};
		})
		.sort((left, right) => {
			if (left.role !== right.role) return left.role === "owner" ? -1 : 1;
			return left.joinedAt.localeCompare(right.joinedAt) || left.uid.localeCompare(right.uid);
		});
}

export function findSharedPointer(lists: readonly UserList[], sharedListId: string): UserList | undefined {
	return lists.find((list) => list.kind === "shared" && list.sharedListId === sharedListId);
}

export function ensureSharedPointer(
	lists: readonly UserList[],
	input: { sharedListId: string; name: string; localId: string; createdAt: Date },
): UserList[] {
	const existing = findSharedPointer(lists, input.sharedListId);
	if (existing) {
		if (existing.name === input.name) return lists as UserList[];
		return lists.map((list) =>
			list.kind === "shared" && list.sharedListId === input.sharedListId
				? { ...list, name: input.name }
				: list,
		);
	}
	if (!hasCustomListRoom(lists)) throw new ListCountCapError();
	return [
		...lists,
		{
			kind: "shared",
			id: input.localId,
			sharedListId: input.sharedListId,
			name: input.name,
			renamable: false,
			createdAt: input.createdAt,
		},
	];
}

export function withoutSharedPointer(lists: readonly UserList[], sharedListId: string): UserList[] {
	if (!findSharedPointer(lists, sharedListId)) return lists as UserList[];
	return lists.filter((list) => !(list.kind === "shared" && list.sharedListId === sharedListId));
}

export function renameSharedPointer(
	lists: readonly UserList[],
	sharedListId: string,
	name: string,
): UserList[] {
	if (!lists.some((list) => list.kind === "shared" && list.sharedListId === sharedListId && list.name !== name)) {
		return lists as UserList[];
	}
	return lists.map((list) =>
		list.kind === "shared" && list.sharedListId === sharedListId ? { ...list, name } : list,
	);
}

/** Option B: the title is in the actor's library, with no membership for the shared list. */
export function upsertActorLibraryTitle(
	movies: readonly UserMovie[],
	item: { id: string; mediaType?: MediaType; title: string; poster?: string | null; rating?: number | null },
): UserMovie[] {
	const id = String(item.id);
	const mediaType = defaultMediaType(item.mediaType);
	const key = catalogKey(id, mediaType);
	if (movies.some((movie) => entryKey(movie) === key)) return movies as UserMovie[];
	return [
		...movies,
		{
			id,
			mediaType,
			title: item.title,
			rating: item.rating ?? 0,
			poster: item.poster ?? "",
			seen: false,
			memberships: [],
		},
	];
}

export function sharedListHasItem(
	items: readonly Pick<SharedListItem, "id" | "mediaType">[] | undefined,
	id: string,
	mediaType?: MediaType,
): boolean {
	if (!items?.length) return false;
	const key = catalogKey(id, mediaType);
	return items.some((item) => catalogKey(item.id, item.mediaType) === key);
}

/** Shared catalog rows as library cards. Membership stays on the shared document. */
export function sharedItemsAsUserMovies(items: readonly SharedListItem[]): UserMovie[] {
	return items.map((item) => ({
		id: item.id,
		mediaType: item.mediaType,
		title: item.title,
		rating: item.rating ?? 0,
		poster: item.poster ?? "",
		seen: false,
		memberships: [],
		timestamp: new Date(item.addedAt),
	}));
}
