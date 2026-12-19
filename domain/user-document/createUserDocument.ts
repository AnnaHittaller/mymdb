import type { MediaType } from "../../types/catalog";
import type { UserList } from "../../types/list";
import type { UserMovie } from "../../types/movie";
import { catalogKey, defaultMediaType } from "../../utils/catalogKey";
import { normalizeSeenKeys } from "./seenKeys";
import { formatMovieRating } from "../../utils/formatMovieRating";
import {
	ListCapError,
	ListCountCapError,
	MAX_LIST_NAME_LENGTH,
	MIN_LIST_NAME_LENGTH,
	MY_MOVIES_LIST_ID,
	WATCH_NEXT_LIST_ID,
} from "./listConstants";
import { cloneList } from "../collab/cloneList";
import { findSharedPointer } from "../collab/pointers";
import {
	entryKey,
	hasCustomListRoom,
	hasListMembership,
	joinedAtMillis,
	listsInUserDisplayOrder,
	normalizeListOrder,
	pickerLists,
	syncListOrder,
	matchesEntry,
	membershipJoinedAt,
} from "./listHelpers";
import { migrateUserDocumentV2 } from "./migrateV2";
import {
	applyMediaTypeHints,
	watchlistEquals,
	type MediaTypeHint,
} from "./reconcileWatchlist";
import {
	type CatalogPrefs,
	DEFAULT_CATALOG_PREFS,
	normalizeCatalogPrefs,
} from "./catalogPrefs";
import {
	type TriggerWarningPrefs,
	DEFAULT_TRIGGER_WARNING_PREFS,
	normalizeTriggerWarningPrefs,
} from "./triggerWarningPrefs";
import { DEFAULT_APP_LOCALE, normalizeAppLocale, type AppLocale } from "../locale/appLocale";
import type { UserDocumentData, UserDocumentStore } from "./types";

const NO_USER_DOCUMENT = "No user document";

export type CatalogUpdate = {
	id: string;
	mediaType?: MediaType;
	title: string;
	rating: number;
	poster: string;
	genres: string[];
	releaseYear?: number | null;
	lastAirYear?: number | null;
	status?: string | null;
};

export type ToggleMoviePayload = {
	id: string;
	mediaType?: MediaType;
	title: string;
	rating: number;
	poster: string;
	genres?: string[];
	seen?: boolean;
};

function displayedRating(rating: number): string {
	return formatMovieRating(rating);
}

function sameGenres(movie: UserMovie, update: CatalogUpdate): boolean {
	const left = movie.genres ?? [];
	const right = update.genres;
	return left.length === right.length && left.every((genre, index) => genre === right[index]);
}

function sameDisplay(movie: UserMovie, update: CatalogUpdate): boolean {
	return (
		movie.title === update.title &&
		movie.poster === update.poster &&
		displayedRating(movie.rating) === displayedRating(update.rating) &&
		sameGenres(movie, update)
	);
}

export function mergeCatalog(
	movies: UserMovie[],
	updates: CatalogUpdate[],
): { movies: UserMovie[]; changed: boolean } {
	const byKey = new Map(
		updates.map((update) => [catalogKey(update.id, defaultMediaType(update.mediaType)), update]),
	);
	let changed = false;
	const next = movies.map((movie) => {
		const update = byKey.get(entryKey(movie));
		if (!update || sameDisplay(movie, update)) {
			return movie;
		}
		changed = true;
		return {
			...movie,
			title: update.title,
			rating: update.rating,
			poster: update.poster,
			genres: update.genres,
		};
	});
	return { movies: changed ? next : movies, changed };
}

function cloneDocument(document: UserDocumentData): UserDocumentData {
	return migrateUserDocumentV2(structuredClone(document));
}

function cloneMovies(movies: UserMovie[]): UserMovie[] {
	return structuredClone(movies);
}

function requireDocument(document: UserDocumentData | null): UserDocumentData {
	if (!document) {
		throw new Error(NO_USER_DOCUMENT);
	}
	return cloneDocument(document);
}

function countInList(movies: UserMovie[], listId: string): number {
	return movies.filter((movie) => hasListMembership(movie, listId)).length;
}

function moviesInListOf(movies: UserMovie[], listId: string): UserMovie[] {
	return cloneMovies(
		movies
			.filter((movie) => hasListMembership(movie, listId))
			.sort(
				(a, b) =>
					joinedAtMillis({
						listId,
						joinedAt: membershipJoinedAt(b, listId) ?? new Date(0),
					})
					- joinedAtMillis({
						listId,
						joinedAt: membershipJoinedAt(a, listId) ?? new Date(0),
					}),
			),
	);
}

function normalizeName(name: string): string {
	return name.trim();
}

function newCustomListId(): string {
	return crypto.randomUUID();
}

function upsertCatalogRow(
	movies: UserMovie[],
	payload: ToggleMoviePayload,
): { movies: UserMovie[]; index: number } {
	const normalized = {
		...payload,
		mediaType: payload.mediaType ? defaultMediaType(payload.mediaType) : undefined,
		seen: payload.seen ?? false,
	};
	const key = entryKey({
		id: normalized.id,
		mediaType: normalized.mediaType,
	});
	const index = movies.findIndex((entry) => entryKey(entry) === key);
	if (index >= 0) {
		const existing = movies[index]!;
		const updated: UserMovie = {
			...existing,
			title: normalized.title,
			rating: normalized.rating,
			poster: normalized.poster,
			...(normalized.genres?.length ? { genres: normalized.genres } : {}),
			...(normalized.mediaType ? { mediaType: normalized.mediaType } : {}),
		};
		const next = [...movies];
		next[index] = updated;
		return { movies: next, index };
	}
	const row: UserMovie = {
		id: String(normalized.id),
		title: normalized.title,
		rating: normalized.rating,
		poster: normalized.poster,
		seen: normalized.seen,
		memberships: [],
		...(normalized.genres?.length ? { genres: normalized.genres } : {}),
		...(normalized.mediaType ? { mediaType: normalized.mediaType } : {}),
	};
	return { movies: [...movies, row], index: movies.length };
}

function addMembership(movie: UserMovie, listId: string, joinedAt = new Date()): UserMovie {
	if (hasListMembership(movie, listId)) {
		return movie;
	}
	return {
		...movie,
		memberships: [...movie.memberships, { listId, joinedAt }],
	};
}

function removeMembership(movie: UserMovie, listId: string): UserMovie {
	return {
		...movie,
		memberships: movie.memberships.filter((m) => m.listId !== listId),
	};
}

function setDedicatedListMembership(
	document: UserDocumentData,
	listId: string,
	payload: ToggleMoviePayload,
	add: boolean,
): UserDocumentData {
	const inList = document.movies.some(
		(movie) =>
			matchesEntry(movie, payload.id, payload.mediaType) && hasListMembership(movie, listId),
	);
	if (add === inList) {
		return document;
	}
	if (!add) {
		const id = payload.id;
		const mediaType = payload.mediaType;
		const nextMovies: UserMovie[] = [];
		for (const movie of document.movies) {
			if (!matchesEntry(movie, id, mediaType) || !hasListMembership(movie, listId)) {
				nextMovies.push(movie);
				continue;
			}
			const stripped = removeMembership(movie, listId);
			if (stripped.memberships.length > 0) {
				nextMovies.push(stripped);
			}
		}
		return { ...document, movies: nextMovies };
	}
	if (countInList(document.movies, listId) >= 200) {
		throw new ListCapError(listId);
	}
	const { movies, index } = upsertCatalogRow(document.movies, payload);
	const movie = addMembership(movies[index]!, listId);
	const nextMovies = movies.map((row, i) => (i === index ? movie : row));
	return { ...document, movies: nextMovies };
}

export function createUserDocument(store: UserDocumentStore) {
	let snapshot = store.current() ? migrateUserDocumentV2(store.current()!) : null;
	const listeners = new Set<() => void>();
	const unsubscribe = store.subscribe((document) => {
		snapshot = document ? migrateUserDocumentV2(document) : null;
		for (const listener of listeners) {
			listener();
		}
	});

	function current(): UserDocumentData | null {
		return snapshot ? cloneDocument(snapshot) : null;
	}

	return {
		movies: () => cloneMovies(snapshot?.movies ?? []),
		watchNext: () => moviesInListOf(snapshot?.movies ?? [], WATCH_NEXT_LIST_ID),
		lists: () => listsInUserDisplayOrder(snapshot?.lists ?? [], snapshot?.listOrder),
		listsForPicker: () => pickerLists(snapshot?.lists ?? []),
		moviesInList: (listId: string) => moviesInListOf(snapshot?.movies ?? [], listId),
		theme: () => snapshot?.theme ?? "",
		locale: () => normalizeAppLocale(snapshot?.locale ?? DEFAULT_APP_LOCALE),
		loaded: () => snapshot != null,
		collabPushEnabled: (): boolean | undefined =>
			snapshot?.collabPushEnabled === true || snapshot?.collabPushEnabled === false
				? snapshot.collabPushEnabled
				: undefined,
		catalogPrefs: () => snapshot?.catalogPrefs ?? { ...DEFAULT_CATALOG_PREFS },
		triggerWarningPrefs: () =>
			snapshot?.triggerWarningPrefs ?? { ...DEFAULT_TRIGGER_WARNING_PREFS },
		listById: (listId: string): UserList | undefined =>
			snapshot?.lists.find((list) => list.id === listId),
		listBySharedListId: (sharedListId: string): UserList | undefined =>
			snapshot ? findSharedPointer(snapshot.lists, sharedListId) : undefined,
		isInList: (listId: string, id: string, mediaType?: MediaType) =>
			(snapshot?.movies ?? []).some(
				(movie) => matchesEntry(movie, id, mediaType) && hasListMembership(movie, listId),
			),
		isOnAnyList: (id: string, mediaType?: MediaType) =>
			(snapshot?.movies ?? []).some(
				(movie) => matchesEntry(movie, id, mediaType) && movie.memberships.length > 0,
			),
		isInMyMovies: (id: string, mediaType?: MediaType) =>
			(snapshot?.movies ?? []).some(
				(movie) =>
					matchesEntry(movie, id, mediaType) && hasListMembership(movie, MY_MOVIES_LIST_ID),
			),
		isInWatchNext: (id: string, mediaType?: MediaType) =>
			(snapshot?.movies ?? []).some(
				(movie) =>
					matchesEntry(movie, id, mediaType) && hasListMembership(movie, WATCH_NEXT_LIST_ID),
			),
		seenKeys: () => normalizeSeenKeys(snapshot?.seenKeys),
		isSeen: (id: string, mediaType?: MediaType) =>
			normalizeSeenKeys(snapshot?.seenKeys).includes(catalogKey(id, mediaType)),
		setSeen: (payload: ToggleMoviePayload, seen: boolean) =>
			store.transact((document) => {
				const currentDoc = requireDocument(document);
				const key = catalogKey(payload.id, payload.mediaType);
				const keys = normalizeSeenKeys(currentDoc.seenKeys);
				const already = keys.includes(key);
				if (seen === already) {
					return currentDoc;
				}
				const nextKeys = seen ? [...keys, key] : keys.filter((entry) => entry !== key);
				return { ...currentDoc, seenKeys: normalizeSeenKeys(nextKeys) };
			}),
		toggleListMembership: (listId: string, payload: ToggleMoviePayload) =>
			store.transact((document) => {
				const currentDoc = requireDocument(document);
				const list = currentDoc.lists.find((entry) => entry.id === listId);
				if (!list || list.kind === "shared") {
					return currentDoc;
				}
				const { movies, index } = upsertCatalogRow(currentDoc.movies, payload);
				const movie = movies[index]!;
				const already = hasListMembership(movie, listId);
				if (already) {
					const stripped = removeMembership(movie, listId);
					const nextMovies =
						stripped.memberships.length === 0
							? movies.filter((_, i) => i !== index)
							: movies.map((row, i) => (i === index ? stripped : row));
					return { ...currentDoc, movies: nextMovies };
				}
				if (countInList(movies, listId) >= 200) {
					throw new ListCapError(listId);
				}
				const withMembership = addMembership(movie, listId);
				const nextMovies = movies.map((row, i) => (i === index ? withMembership : row));
				return { ...currentDoc, movies: nextMovies };
			}),
		removeFromList: (listId: string, id: string, mediaType?: MediaType) =>
			store.transact((document) => {
				const currentDoc = requireDocument(document);
				const list = currentDoc.lists.find((entry) => entry.id === listId);
				if (list?.kind === "shared") {
					return currentDoc;
				}
				const nextMovies: UserMovie[] = [];
				for (const movie of currentDoc.movies) {
					if (!matchesEntry(movie, id, mediaType) || !hasListMembership(movie, listId)) {
						nextMovies.push(movie);
						continue;
					}
					const stripped = removeMembership(movie, listId);
					if (stripped.memberships.length > 0) {
						nextMovies.push(stripped);
					}
				}
				return { ...currentDoc, movies: nextMovies };
			}),
		setMyMovies: (payload: ToggleMoviePayload, add: boolean) =>
			store.transact((document) => {
				const currentDoc = requireDocument(document);
				return setDedicatedListMembership(currentDoc, MY_MOVIES_LIST_ID, payload, add);
			}),
		setWatchNext: (payload: ToggleMoviePayload, add: boolean) =>
			store.transact((document) => {
				const currentDoc = requireDocument(document);
				return setDedicatedListMembership(currentDoc, WATCH_NEXT_LIST_ID, payload, add);
			}),
		createList: (name: string) =>
			store.transact((document) => {
				const currentDoc = requireDocument(document);
				const trimmed = normalizeName(name);
				if (trimmed.length < MIN_LIST_NAME_LENGTH || trimmed.length > MAX_LIST_NAME_LENGTH) {
					throw new Error("Invalid list name");
				}
				if (!hasCustomListRoom(currentDoc.lists)) {
					throw new ListCountCapError();
				}
				const list: UserList = {
					id: newCustomListId(),
					kind: "custom",
					name: trimmed,
					renamable: true,
					createdAt: new Date(),
				};
				const nextLists = [...currentDoc.lists, list];
				const nextOrder = syncListOrder(
					nextLists,
					currentDoc.listOrder?.length ? [...currentDoc.listOrder, list.id] : undefined,
				);
				return {
					...currentDoc,
					lists: nextLists,
					...(nextOrder ? { listOrder: nextOrder } : {}),
				};
			}),
		renameList: (listId: string, name: string) =>
			store.transact((document) => {
				const currentDoc = requireDocument(document);
				const list = currentDoc.lists.find((entry) => entry.id === listId);
				if (!list?.renamable) {
					return currentDoc;
				}
				const trimmed = normalizeName(name);
				if (trimmed.length < MIN_LIST_NAME_LENGTH || trimmed.length > MAX_LIST_NAME_LENGTH) {
					throw new Error("Invalid list name");
				}
				return {
					...currentDoc,
					lists: currentDoc.lists.map((entry) =>
						entry.id === listId ? { ...entry, name: trimmed } : entry,
					),
				};
			}),
		deleteList: (listId: string) =>
			store.transact((document) => {
				const currentDoc = requireDocument(document);
				const list = currentDoc.lists.find((entry) => entry.id === listId);
				if (list?.kind !== "custom") {
					return currentDoc;
				}
				const nextMovies: UserMovie[] = [];
				for (const movie of currentDoc.movies) {
					const stripped = removeMembership(movie, listId);
					if (stripped.memberships.length > 0) {
						nextMovies.push(stripped);
					}
				}
				const nextLists = currentDoc.lists.filter((entry) => entry.id !== listId);
				const nextOrder = syncListOrder(
					nextLists,
					currentDoc.listOrder?.filter((id) => id !== listId),
				);
				return {
					...currentDoc,
					lists: nextLists,
					movies: nextMovies,
					...(nextOrder ? { listOrder: nextOrder } : {}),
				};
			}),
		setListOrder: (listOrder: string[]) =>
			store.transact((document) => {
				const currentDoc = requireDocument(document);
				const nextOrder = normalizeListOrder(currentDoc.lists, listOrder);
				return { ...currentDoc, listOrder: nextOrder };
			}),
		cloneCustomList: async (sourceListId: string, name: string) => {
			let outcome: { listId: string; skippedCap: number } | undefined;
			await store.transact((document) => {
				const currentDoc = requireDocument(document);
				const source = currentDoc.lists.find((entry) => entry.id === sourceListId);
				if (source?.kind !== "custom") {
					throw new Error("Invalid list");
				}
				const listId = newCustomListId();
				const now = new Date();
				const items = moviesInListOf(currentDoc.movies, sourceListId).map((movie) => ({
					id: movie.id,
					mediaType: movie.mediaType,
					title: movie.title,
					poster: movie.poster,
					rating: movie.rating,
				}));
				const cloned = cloneList({
					lists: currentDoc.lists,
					movies: currentDoc.movies,
					items,
					name,
					listId,
					now,
				});
				outcome = { listId: cloned.listId, skippedCap: cloned.skippedCap };
				const nextOrder = syncListOrder(
					cloned.lists,
					currentDoc.listOrder?.length ? [...currentDoc.listOrder, listId] : undefined,
				);
				return {
					...currentDoc,
					lists: cloned.lists,
					movies: cloned.movies,
					...(nextOrder ? { listOrder: nextOrder } : {}),
				};
			});
			if (!outcome) {
				throw new Error("Could not duplicate list");
			}
			return outcome;
		},
		setTheme: (theme: string) =>
			store.transact((document) => {
				const current = requireDocument(document);
				return { ...current, theme };
			}),
		setLocale: (locale: AppLocale) =>
			store.transact((document) => {
				const current = requireDocument(document);
				const next = normalizeAppLocale(locale);
				if (normalizeAppLocale(current.locale) === next) {
					return current;
				}
				return { ...current, locale: next };
			}),
		setCatalogPrefs: (patch: Partial<CatalogPrefs>) =>
			store.transact((document) => {
				const current = requireDocument(document);
				const previous = current.catalogPrefs ?? { ...DEFAULT_CATALOG_PREFS };
				const next = normalizeCatalogPrefs({ ...previous, ...patch });
				if (
					previous.region === next.region
					&& previous.movieGenreIds.join(",") === next.movieGenreIds.join(",")
					&& previous.tvGenreIds.join(",") === next.tvGenreIds.join(",")
					&& previous.watchProviderIds.join(",") === next.watchProviderIds.join(",")
					&& previous.keywordIds.join(",") === next.keywordIds.join(",")
				) {
					return current;
				}
				return { ...current, catalogPrefs: next };
			}),
		setTriggerWarningPrefs: (patch: Partial<TriggerWarningPrefs>) =>
			store.transact((document) => {
				const current = requireDocument(document);
				const previous = current.triggerWarningPrefs ?? { ...DEFAULT_TRIGGER_WARNING_PREFS };
				const next = normalizeTriggerWarningPrefs({ ...previous, ...patch });
				if (previous.topicIds.join(",") === next.topicIds.join(",")) {
					return current;
				}
				return { ...current, triggerWarningPrefs: next };
			}),
		setUsername: (username: string) =>
			store.transact((document) => {
				const current = requireDocument(document);
				return { ...current, username };
			}),
		repairWatchlist: (hints: MediaTypeHint[]) =>
			store.transact((document) => {
				const current = requireDocument(document);
				const next = applyMediaTypeHints(current.movies, hints);
				if (watchlistEquals(current.movies, next)) {
					return current;
				}
				return { ...current, movies: next };
			}),
		refreshCatalog: async (updates: CatalogUpdate[]) => {
			const snap = current();
			if (!snap) {
				throw new Error(NO_USER_DOCUMENT);
			}
			if (!mergeCatalog(snap.movies, updates).changed) {
				return;
			}
			await store.transact((document) => {
				const latest = requireDocument(document);
				const merged = mergeCatalog(latest.movies, updates);
				return merged.changed ? { ...latest, movies: merged.movies } : latest;
			});
		},
		onChange: (listener: () => void) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		stop: unsubscribe,
	};
}
