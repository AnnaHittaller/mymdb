import type { MediaType } from "../../types/catalog";
import type { UserList } from "../../types/list";
import type { UserMovie } from "../../types/movie";
import { catalogKey, defaultMediaType } from "../../utils/catalogKey";
import {
	ListCountCapError,
	MAX_LIST_NAME_LENGTH,
	MAX_LIST_TITLES,
	MIN_LIST_NAME_LENGTH,
} from "../user-document/listConstants";
import { entryKey, hasCustomListRoom } from "../user-document/listHelpers";

export type CloneListItem = {
	id: string;
	mediaType?: MediaType;
	title: string;
	poster?: string | null;
	rating?: number | null;
};

export type CloneListResult = {
	lists: UserList[];
	movies: UserMovie[];
	listId: string;
	skippedCap: number;
};

/**
 * New private custom list. Copies titles only — no members, invite, or activity.
 * Earlier items stay newer so the list page order matches the source.
 * Titles past the per-list cap are skipped (`skippedCap`) instead of failing the clone.
 */
export function cloneList(input: {
	lists: readonly UserList[];
	movies: readonly UserMovie[];
	items: readonly CloneListItem[];
	name: string;
	listId: string;
	now: Date;
}): CloneListResult {
	const name = input.name.trim();
	if (name.length < MIN_LIST_NAME_LENGTH || name.length > MAX_LIST_NAME_LENGTH) {
		throw new Error("Invalid list name");
	}
	if (!hasCustomListRoom(input.lists)) {
		throw new ListCountCapError();
	}
	const listId = input.listId.trim();
	if (!listId) throw new Error("Invalid list id");
	if (input.lists.some((list) => list.id === listId)) {
		throw new Error("List id already exists");
	}

	const seen = new Set<string>();
	const unique: CloneListItem[] = [];
	for (const item of input.items) {
		const id = String(item.id).trim();
		if (!id) continue;
		const key = catalogKey(id, item.mediaType);
		if (seen.has(key)) continue;
		seen.add(key);
		unique.push(item);
	}
	const kept = unique.slice(0, MAX_LIST_TITLES);
	const skippedCap = unique.length - kept.length;

	const movies = input.movies.map((movie) => ({
		...movie,
		memberships: movie.memberships.slice(),
	}));
	const indexByKey = new Map<string, number>();
	for (let index = 0; index < movies.length; index += 1) {
		const key = entryKey(movies[index]!);
		if (!indexByKey.has(key)) indexByKey.set(key, index);
	}

	kept.forEach((item, index) => {
		const id = String(item.id);
		const mediaType = defaultMediaType(item.mediaType);
		const key = catalogKey(id, mediaType);
		const joinedAt = new Date(input.now.getTime() - index);
		const existingIndex = indexByKey.get(key);
		if (existingIndex === undefined) {
			const row: UserMovie = {
				id,
				mediaType,
				title: item.title,
				rating: item.rating ?? 0,
				poster: item.poster ?? "",
				seen: false,
				memberships: [{ listId, joinedAt }],
			};
			indexByKey.set(key, movies.length);
			movies.push(row);
			return;
		}
		const existing = movies[existingIndex]!;
		if (existing.memberships.some((membership) => membership.listId === listId)) return;
		movies[existingIndex] = {
			...existing,
			memberships: [...existing.memberships, { listId, joinedAt }],
		};
	});

	const list: UserList = {
		id: listId,
		kind: "custom",
		name,
		renamable: true,
		createdAt: input.now,
	};

	return {
		lists: [...input.lists, list],
		movies,
		listId,
		skippedCap,
	};
}
