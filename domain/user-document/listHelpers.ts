import type { UserList, ListMembership } from "../../types/list";

import type { UserMovie } from "../../types/movie";
import type { MediaType } from "../../types/catalog";
import { catalogKey, defaultMediaType } from "../../utils/catalogKey";
import {
	LEGACY_FAVORITES_LIST_ID,
	MAX_CUSTOM_LISTS,
	MY_MOVIES_LIST_ID,
	WATCH_NEXT_LIST_ID,
} from "./listConstants";

const LEGACY_LIST_PATH_ALIASES = new Map<string, string>([
	[LEGACY_FAVORITES_LIST_ID, MY_MOVIES_LIST_ID],
]);

export function joinedAtMillis(membership: ListMembership): number {
	const value = membership.joinedAt;
	if (value instanceof Date) return value.getTime();
	return 0;
}

export function movieActivityMillis(movie: UserMovie): number {
	if (movie.memberships?.length) {
		return Math.max(...movie.memberships.map(joinedAtMillis));
	}
	const timestamp = movie.timestamp;
	if (timestamp instanceof Date) return timestamp.getTime();
	return 0;
}

export function entryKey(movie: Pick<UserMovie, "id" | "mediaType">): string {
	return catalogKey(movie.id, defaultMediaType(movie.mediaType));
}

export function matchesEntry(
	movie: UserMovie,
	id: string,
	queryMediaType?: MediaType,
): boolean {
	if (String(movie.id) !== String(id)) return false;
	const wantedType = queryMediaType ?? defaultMediaType(movie.mediaType);
	return entryKey(movie) === catalogKey(id, wantedType);
}

export function hasListMembership(movie: UserMovie, listId: string): boolean {
	return movie.memberships.some((m) => m.listId === listId);
}

export function membershipJoinedAt(movie: UserMovie, listId: string): Date | undefined {
	return movie.memberships.find((m) => m.listId === listId)?.joinedAt;
}

function createdAtMillis(list: UserList): number {
	return list.createdAt instanceof Date ? list.createdAt.getTime() : 0;
}

export function countsTowardCustomListCap(list: UserList): boolean {
	return list.kind === "custom" || list.kind === "shared";
}

export function customListCapCount(lists: readonly UserList[]): number {
	let count = 0;
	for (const list of lists) {
		if (countsTowardCustomListCap(list)) count += 1;
	}
	return count;
}

export function hasCustomListRoom(lists: readonly UserList[]): boolean {
	return customListCapCount(lists) < MAX_CUSTOM_LISTS;
}

export const COLLABORATIVE_LIST_ID_RE =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isCollaborativeListId(value: string): boolean {
	return COLLABORATIVE_LIST_ID_RE.test(value.trim());
}

export function collaborativeListPath(sharedListId: string): string {
	return `/lists/c/${sharedListId}`;
}

export function listsInDefaultOrder(lists: UserList[]): UserList[] {
	const watchNext = lists.find((l) => l.id === WATCH_NEXT_LIST_ID);
	const myMovies = lists.find((l) => l.id === MY_MOVIES_LIST_ID);
	const personal = lists
		.filter((list) => list.kind === "custom" || list.kind === "shared")
		.sort((a, b) => {
			const delta = createdAtMillis(a) - createdAtMillis(b);
			if (delta !== 0) return delta;
			return a.id.localeCompare(b.id);
		});
	const result: UserList[] = [];
	if (watchNext) result.push(watchNext);
	if (myMovies) result.push(myMovies);
	return [...result, ...personal];
}

/** @alias listsInDefaultOrder */
export const listsInDisplayOrder = listsInDefaultOrder;

export function defaultListOrderIds(lists: readonly UserList[]): string[] {
	return listsInDefaultOrder([...lists]).map((list) => list.id);
}

export function normalizeListOrder(lists: readonly UserList[], listOrder: readonly string[]): string[] {
	const ids = new Set(lists.map((list) => list.id));
	const ordered: string[] = [];
	const seen = new Set<string>();
	for (const id of listOrder) {
		if (!ids.has(id) || seen.has(id)) continue;
		ordered.push(id);
		seen.add(id);
	}
	const missing = lists.filter((list) => !seen.has(list.id));
	if (missing.length) {
		for (const list of listsInDefaultOrder(missing)) {
			ordered.push(list.id);
		}
	}
	return ordered;
}

export function listsByOrderedIds(lists: readonly UserList[], orderedIds: readonly string[]): UserList[] {
	const byId = new Map(lists.map((list) => [list.id, list]));
	return orderedIds.flatMap((id) => {
		const list = byId.get(id);
		return list ? [list] : [];
	});
}

export function listsInUserDisplayOrder(lists: UserList[], listOrder?: string[] | null): UserList[] {
	if (!listOrder?.length) {
		return listsInDefaultOrder(lists);
	}
	return listsByOrderedIds(lists, normalizeListOrder(lists, listOrder));
}

export function syncListOrder(
	lists: readonly UserList[],
	listOrder: string[] | undefined,
): string[] | undefined {
	if (!listOrder?.length) return undefined;
	return normalizeListOrder(lists, listOrder);
}

export function pickerLists(lists: UserList[]): UserList[] {
	return listsInDefaultOrder(lists);
}

export function slugifyListTitle(name: string): string {
	return name
		.normalize("NFKD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
}

/** Path segment for each list. System lists keep their id. Custom lists use the title. */
export function listPathSegments(lists: UserList[]): Map<string, string> {
	const segments = new Map<string, string>();
	const used = new Set<string>();

	for (const list of lists) {
		if (list.kind !== "system") continue;
		segments.set(list.id, list.id);
		used.add(list.id);
	}

	const custom = lists
		.filter((list) => list.kind === "custom" || list.kind === "shared")
		.slice()
		.sort((a, b) => {
			const delta = createdAtMillis(a) - createdAtMillis(b);
			if (delta !== 0) return delta;
			return a.id.localeCompare(b.id);
		});

	for (const list of custom) {
		const base = slugifyListTitle(list.name) || list.id;
		let candidate = base;
		let suffix = 2;
		while (used.has(candidate)) {
			candidate = `${base}-${suffix}`;
			suffix += 1;
		}
		used.add(candidate);
		segments.set(list.id, candidate);
	}

	return segments;
}

export function listPathSegment(list: UserList, lists: UserList[]): string {
	return listPathSegments(lists).get(list.id) ?? list.id;
}

export function listPath(list: UserList, lists: UserList[]): string {
	if (list.kind === "shared") return collaborativeListPath(list.sharedListId);
	return `/lists/${listPathSegment(list, lists)}`;
}

export function findListByPathSegment(lists: UserList[], segment: string): UserList | undefined {
	const canonicalId = LEGACY_LIST_PATH_ALIASES.get(segment) ?? segment;
	const segments = listPathSegments(lists);
	return (
		lists.find((list) => segments.get(list.id) === segment)
		?? lists.find((list) => list.id === canonicalId)
		?? lists.find((list) => list.id === segment)
	);
}