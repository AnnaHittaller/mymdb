import type { UserList, ListMembership } from "../../types/list";

import type { UserMovie } from "../../types/movie";
import {
	LEGACY_FAVORITES_LIST_ID,
	LEGACY_FAVORITES_SEED_NAME,
	MY_MOVIES_LIST_ID,
	MY_MOVIES_SEED_NAME,
	SCHEMA_VERSION_V2,
	SYSTEM_LIST_EPOCH,
	WATCH_NEXT_LIST_ID,
	WATCH_NEXT_SEED_NAME,
} from "./listConstants";
import { DEFAULT_CATALOG_PREFS, normalizeCatalogPrefs } from "./catalogPrefs";
import { DEFAULT_TRIGGER_WARNING_PREFS, normalizeTriggerWarningPrefs } from "./triggerWarningPrefs";
import { DEFAULT_APP_LOCALE, normalizeAppLocale } from "../locale/appLocale";
import { normalizeSeenKeys } from "./seenKeys";
import type { UserDocumentData } from "./types";

function toDate(value: unknown): Date {
	if (value instanceof Date) return value;
	if (value && typeof value === "object" && "toDate" in value && typeof value.toDate === "function") {
		return value.toDate();
	}
	if (typeof value === "string" || typeof value === "number") {
		const parsed = new Date(value);
		if (!Number.isNaN(parsed.getTime())) return parsed;
	}
	return new Date(0);
}

export function defaultSystemLists(): UserList[] {
	return [
		{
			id: WATCH_NEXT_LIST_ID,
			kind: "system",
			name: WATCH_NEXT_SEED_NAME,
			renamable: false,
			createdAt: SYSTEM_LIST_EPOCH,
		},
		{
			id: MY_MOVIES_LIST_ID,
			kind: "system",
			name: MY_MOVIES_SEED_NAME,
			renamable: true,
			createdAt: SYSTEM_LIST_EPOCH,
		},
	];
}

function isSystemListId(id: string): boolean {
	return (
		id === MY_MOVIES_LIST_ID
		|| id === LEGACY_FAVORITES_LIST_ID
		|| id === WATCH_NEXT_LIST_ID
	);
}

function normalizeMyMoviesName(storedName: string | undefined, fallback: string): string {
	const trimmed = storedName?.trim();
	if (!trimmed || trimmed === LEGACY_FAVORITES_SEED_NAME) {
		return fallback;
	}
	return trimmed;
}

function normalizeLists(lists: UserList[] | undefined): UserList[] {
	const system = defaultSystemLists();
	if (!lists?.length) return system;

	const byId = new Map<string, UserList>();
	for (const list of lists) {
		const id = list.id === LEGACY_FAVORITES_LIST_ID ? MY_MOVIES_LIST_ID : list.id;
		const existing = byId.get(id);
		if (!existing) {
			byId.set(id, { ...list, id, createdAt: toDate(list.createdAt) });
			continue;
		}
		if (list.kind === "system" || existing.kind !== "system") {
			byId.set(id, { ...list, id, kind: "system", createdAt: toDate(list.createdAt) });
		}
	}

	const merged = system.map((sys) => {
		const stored = byId.get(sys.id);
		if (!stored) return sys;
		if (sys.id === MY_MOVIES_LIST_ID) {
			return {
				...sys,
				name: normalizeMyMoviesName(stored.name, MY_MOVIES_SEED_NAME),
			};
		}
		return {
			...sys,
			name: stored.name?.trim() ? stored.name : sys.name,
			renamable: false,
		};
	});

	const custom = [...byId.values()]
		.filter((list) => list.kind === "custom" && !isSystemListId(list.id))
		.map((list) => ({
			...list,
			createdAt: toDate(list.createdAt),
			renamable: true,
		}));

	return [...merged, ...custom];
}

function dedupeMemberships(memberships: ListMembership[]): ListMembership[] {
	const byList = new Map<string, ListMembership>();
	for (const membership of memberships) {
		const listId =
			membership.listId === LEGACY_FAVORITES_LIST_ID
				? MY_MOVIES_LIST_ID
				: membership.listId;
		const existing = byList.get(listId);
		if (!existing) {
			byList.set(listId, { ...membership, listId });
			continue;
		}
		if (toDate(membership.joinedAt).getTime() < toDate(existing.joinedAt).getTime()) {
			byList.set(listId, { ...membership, listId });
		}
	}
	return [...byList.values()];
}

function migrateMovieMemberships(movies: UserMovie[]): UserMovie[] {
	return movies.map((movie) => {
		if (!movie.memberships?.length) return movie;
		return {
			...movie,
			memberships: dedupeMemberships(movie.memberships),
		};
	});
}

function parseMemberships(value: unknown): ListMembership[] | null {
	if (!Array.isArray(value)) return null;
	const parsed: ListMembership[] = [];
	for (const item of value) {
		if (!item || typeof item !== "object") continue;
		const row = item as Record<string, unknown>;
		if (typeof row.listId !== "string") continue;
		parsed.push({ listId: row.listId, joinedAt: toDate(row.joinedAt) });
	}
	return parsed;
}

function legacyMovieToV2(movie: UserMovie): UserMovie {
	if (movie.memberships?.length) {
		return { ...movie, memberships: dedupeMemberships(movie.memberships) };
	}
	const joinedAt = movie.timestamp ? toDate(movie.timestamp) : new Date();
	const memberships: ListMembership[] = [{ listId: MY_MOVIES_LIST_ID, joinedAt }];
	if (movie.next) {
		memberships.push({ listId: WATCH_NEXT_LIST_ID, joinedAt });
	}
	const { next, timestamp, ...rest } = movie;
	return { ...rest, memberships };
}

export function isV2Document(doc: UserDocumentData): boolean {
	return (doc.schemaVersion ?? 0) >= SCHEMA_VERSION_V2 && Array.isArray(doc.lists) && doc.lists.length > 0;
}

export function migrateUserDocumentV2(doc: UserDocumentData): UserDocumentData {
	const lists = normalizeLists(doc.lists);
	const movies = migrateMovieMemberships(
		(doc.movies ?? []).map((movie) =>
			movie.memberships?.length ? { ...movie, memberships: [...movie.memberships] } : legacyMovieToV2(movie),
		),
	);

	const catalogPrefs = doc.catalogPrefs
		? normalizeCatalogPrefs(doc.catalogPrefs)
		: { ...DEFAULT_CATALOG_PREFS };

	const triggerWarningPrefs = doc.triggerWarningPrefs
		? normalizeTriggerWarningPrefs(doc.triggerWarningPrefs)
		: { ...DEFAULT_TRIGGER_WARNING_PREFS };

	const locale = normalizeAppLocale(doc.locale ?? DEFAULT_APP_LOCALE);

	const seenKeys = normalizeSeenKeys(doc.seenKeys);

	if (isV2Document({ ...doc, lists, movies })) {
		return {
			...doc,
			schemaVersion: SCHEMA_VERSION_V2,
			locale,
			catalogPrefs,
			triggerWarningPrefs,
			lists,
			movies,
			seenKeys,
		};
	}

	return {
		...doc,
		schemaVersion: SCHEMA_VERSION_V2,
		locale,
		catalogPrefs,
		triggerWarningPrefs,
		lists,
		movies,
		seenKeys,
	};
}

export function parseMembershipsFromFirestore(value: unknown): ListMembership[] {
	return parseMemberships(value) ?? [];
}