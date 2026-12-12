import { doc } from "firebase/firestore";
import type { ComputedRef, InjectionKey } from "vue";
import { useCurrentUser, useDocument, useFirebaseAuth, useFirestore } from "vuefire";
import { CACHE_DURATION, CATALOG_SUMMARY_CHUNK } from "../constants/movie";
import {
	createUserDocument,
	type CatalogUpdate,
	type ToggleMoviePayload,
} from "../domain/user-document/createUserDocument";
import {
	MY_MOVIES_LIST_ID,
	WATCH_NEXT_LIST_ID,
} from "../domain/user-document/listConstants";
import type { MediaTypeHint } from "../domain/user-document/reconcileWatchlist";
import { applyLibraryImport } from "../domain/library-backup/applyLibraryImport";
import type { LibraryImportCollaborativeContext } from "../domain/library-backup/collaborativeBackup";
import type { LibraryImportResult, LibraryImportSelection } from "../domain/library-backup/planLibraryImport";
import { createVueFireUserDocumentStore } from "../domain/user-document/vueFireStore";
import type { LibraryBackupFile } from "../types/libraryBackup";
import type { MediaType } from "../types/catalog";
import type { CatalogPrefs } from "../domain/user-document/catalogPrefs";
import type { TriggerWarningPrefs } from "../domain/user-document/triggerWarningPrefs";
import type { AppLocale } from "../domain/locale/appLocale";
import type { UserList } from "../types/list";
import type { UserMovie } from "../types/movie";
import { catalogLanguageParam } from "./catalogLanguage";
import { catalogKey, defaultMediaType } from "../utils/catalogKey";

export type UserDocumentApi = {
	movies: ComputedRef<UserMovie[]>;
	watchNext: ComputedRef<UserMovie[]>;
	lists: ComputedRef<UserList[]>;
	listsForPicker: ComputedRef<UserList[]>;
	theme: ComputedRef<string>;
	locale: ComputedRef<AppLocale>;
	loaded: ComputedRef<boolean>;
	collabPushEnabled: ComputedRef<boolean | undefined>;
	catalogPrefs: ComputedRef<CatalogPrefs>;
	triggerWarningPrefs: ComputedRef<TriggerWarningPrefs>;
	moviesInList: (listId: string) => UserMovie[];
	listById: (listId: string) => UserList | undefined;
	listBySharedListId: (sharedListId: string) => UserList | undefined;
	isInList: (listId: string, id: string, mediaType?: MediaType) => boolean;
	isOnAnyList: (id: string, mediaType?: MediaType) => boolean;
	isInMyMovies: (id: string, mediaType?: MediaType) => boolean;
	isInWatchNext: (id: string, mediaType?: MediaType) => boolean;
	toggleListMembership: (listId: string, payload: ToggleMoviePayload) => Promise<void>;
	removeFromList: (listId: string, id: string, mediaType?: MediaType) => Promise<void>;
	setMyMovies: (payload: ToggleMoviePayload, add: boolean) => Promise<void>;
	setWatchNext: (payload: ToggleMoviePayload, add: boolean) => Promise<void>;
	seenKeys: ComputedRef<readonly string[]>;
	isSeen: (id: string, mediaType?: MediaType) => boolean;
	setSeen: (payload: ToggleMoviePayload, seen: boolean) => Promise<void>;
	createList: (name: string) => Promise<void>;
	cloneCustomList: (
		sourceListId: string,
		name: string,
	) => Promise<{ listId: string; skippedCap: number } | undefined>;
	renameList: (listId: string, name: string) => Promise<void>;
	deleteList: (listId: string) => Promise<void>;
	setListOrder: (listOrder: string[]) => Promise<void>;
	setTheme: (theme: string) => Promise<void>;
	setLocale: (locale: AppLocale) => Promise<void>;
	refreshLibraryCatalog: () => Promise<void>;
	setCatalogPrefs: (patch: Partial<CatalogPrefs>) => Promise<void>;
	setTriggerWarningPrefs: (patch: Partial<TriggerWarningPrefs>) => Promise<void>;
	setUsername: (username: string) => Promise<void>;
	repairWatchlist: (hints: MediaTypeHint[]) => Promise<void>;
	importLibraryBackup: (
		file: LibraryBackupFile,
		selection: LibraryImportSelection,
		collaborative?: LibraryImportCollaborativeContext,
	) => Promise<LibraryImportResult | undefined>;
	myMoviesListId: typeof MY_MOVIES_LIST_ID;
	watchNextListId: typeof WATCH_NEXT_LIST_ID;
};

/** Symbol.for so duplicate composable chunks still share the same injection key. */
const userDocumentKey: InjectionKey<UserDocumentApi> = Symbol.for("mymdb:user-document");
const userDocumentRegistryKey = Symbol.for("mymdb:user-document-by-app");

function userDocumentByApp(): WeakMap<object, UserDocumentApi> {
	const store = globalThis as Record<symbol, WeakMap<object, UserDocumentApi>>;
	store[userDocumentRegistryKey] ??= new WeakMap();
	return store[userDocumentRegistryKey];
}

export function provideUserDocument() {
	const user = useCurrentUser();
	const db = useFirestore();
	const firebaseAuth = useFirebaseAuth();
	// Wait until Firebase Auth has a token. A session-hydrated user is visible
	// before that, and the first Firestore listen is then denied and stays empty.
	const authReady = ref(false);
	onMounted(() => {
		const pending = firebaseAuth?.authStateReady() ?? Promise.resolve();
		void pending.finally(() => {
			authReady.value = true;
		});
	});
	const userRef = computed(() =>
		authReady.value && user.value?.uid ? doc(db, "users", user.value.uid) : null,
	);
	const userDoc = useDocument(userRef);
	const version = ref(0);
	const offlineReady = import.meta.client ? useOfflineReady() : null;
	const writeToast = import.meta.client ? useToast() : null;
	const { t: translate } = useI18n();

	function blockOfflineWrite(): boolean {
		if (!offlineReady?.isOffline.value) {
			return false;
		}
		writeToast?.add({
			...offlineWriteToastCopy(translate),
			color: "neutral",
			duration: 8_000,
		});
		return true;
	}

	async function guardedWrite<T>(action: () => Promise<T>): Promise<T | undefined> {
		if (blockOfflineWrite()) {
			return undefined;
		}
		return action();
	}

	const store = createVueFireUserDocumentStore(db, () => user.value?.uid ?? null, userDoc);
	const document = createUserDocument(store);
	const stopNotify = document.onChange(() => {
		version.value += 1;
	});

	onScopeDispose(() => {
		stopNotify();
		document.stop();
		store.dispose();
	});

	if (import.meta.client) {
		watchCatalogRefresh(
			() => {
				version.value;
				return user.value?.uid ?? null;
			},
			() => document.movies(),
			(updates) => document.refreshCatalog(updates),
		);
	}

	const api: UserDocumentApi = {
		movies: computed(() => {
			version.value;
			return document.movies();
		}),
		watchNext: computed(() => {
			version.value;
			return document.watchNext();
		}),
		lists: computed(() => {
			version.value;
			return document.lists();
		}),
		listsForPicker: computed(() => {
			version.value;
			return document.listsForPicker();
		}),
		theme: computed(() => {
			version.value;
			return document.theme();
		}),
		locale: computed(() => {
			version.value;
			return document.locale();
		}),
		loaded: computed(() => {
			version.value;
			return document.loaded();
		}),
		collabPushEnabled: computed(() => {
			version.value;
			return document.collabPushEnabled();
		}),
		catalogPrefs: computed(() => {
			version.value;
			return document.catalogPrefs();
		}),
		triggerWarningPrefs: computed(() => {
			version.value;
			return document.triggerWarningPrefs();
		}),
		moviesInList: (listId: string) => {
			version.value;
			return document.moviesInList(listId);
		},
		listById: (listId: string) => {
			version.value;
			return document.listById(listId);
		},
		listBySharedListId: (sharedListId: string) => {
			version.value;
			return document.listBySharedListId(sharedListId);
		},
		isInList: (listId: string, id: string, mediaType?: MediaType) => {
			version.value;
			return document.isInList(listId, id, mediaType);
		},
		isOnAnyList: (id: string, mediaType?: MediaType) => {
			version.value;
			return document.isOnAnyList(id, mediaType);
		},
		isInMyMovies: (id: string, mediaType?: MediaType) => {
			version.value;
			return document.isInMyMovies(id, mediaType);
		},
		isInWatchNext: (id: string, mediaType?: MediaType) => {
			version.value;
			return document.isInWatchNext(id, mediaType);
		},
		toggleListMembership: (listId, payload) =>
			guardedWrite(() => document.toggleListMembership(listId, payload)),
		removeFromList: (listId, id, mediaType) =>
			guardedWrite(() => document.removeFromList(listId, id, mediaType)),
		setMyMovies: (payload, add) => guardedWrite(() => document.setMyMovies(payload, add)),
		setWatchNext: (payload, add) => guardedWrite(() => document.setWatchNext(payload, add)),
		seenKeys: computed(() => {
			version.value;
			return document.seenKeys();
		}),
		isSeen: (id: string, mediaType?: MediaType) => {
			version.value;
			return document.isSeen(id, mediaType);
		},
		setSeen: (payload, seen) => guardedWrite(() => document.setSeen(payload, seen)),
		createList: (name) => guardedWrite(() => document.createList(name)),
		cloneCustomList: (sourceListId, name) =>
			guardedWrite(() => document.cloneCustomList(sourceListId, name)),
		renameList: (listId, name) => guardedWrite(() => document.renameList(listId, name)),
		deleteList: (listId) => guardedWrite(() => document.deleteList(listId)),
		setListOrder: (listOrder) => guardedWrite(() => document.setListOrder(listOrder)),
		setTheme: (theme) => guardedWrite(() => document.setTheme(theme)),
		setLocale: (locale) => guardedWrite(() => document.setLocale(locale)),
		refreshLibraryCatalog: async () => {
			if (!import.meta.client) {
				return;
			}
			const uid = user.value?.uid;
			if (!uid || blockOfflineWrite()) {
				return;
			}
			if (!navigator.onLine) {
				return;
			}
			try {
				const list = document.movies();
				if (list.length === 0) {
					return;
				}
				const language = catalogLanguageParam();
				const updates = await fetchCatalogSummaries(list, language);
				await document.refreshCatalog(updates);
				localStorage.setItem(catalogRefreshKey(uid, language), String(Date.now()));
			} catch {
				/* ignore */
			}
		},
		setCatalogPrefs: (patch) => guardedWrite(() => document.setCatalogPrefs(patch)),
		setTriggerWarningPrefs: (patch) => guardedWrite(() => document.setTriggerWarningPrefs(patch)),
		setUsername: (username) => guardedWrite(() => document.setUsername(username)),
		repairWatchlist: (hints) => guardedWrite(() => document.repairWatchlist(hints)),
		importLibraryBackup: (file, selection, collaborative) =>
			guardedWrite(() => applyLibraryImport(store, file, selection, collaborative)),
		myMoviesListId: MY_MOVIES_LIST_ID,
		watchNextListId: WATCH_NEXT_LIST_ID,
	};

	provide(userDocumentKey, api);
	const nuxtApp = tryUseNuxtApp();
	if (nuxtApp) {
		userDocumentByApp().set(nuxtApp, api);
	}
	return api;
}

const CATALOG_REFRESH_STORAGE_PREFIX = "mymdb:catalog-refresh:";

function catalogRefreshKey(uid: string, language: string) {
	return `${CATALOG_REFRESH_STORAGE_PREFIX}${uid}:${language}`;
}

function catalogRefreshIsFresh(uid: string, language: string) {
	const raw = localStorage.getItem(catalogRefreshKey(uid, language));
	const stamp = raw ? Number(raw) : Number.NaN;
	return Number.isFinite(stamp) && Date.now() - stamp < CACHE_DURATION;
}

async function fetchCatalogSummaries(
	movies: UserMovie[],
	language: string,
): Promise<CatalogUpdate[]> {
	const updates: CatalogUpdate[] = [];
	for (let index = 0; index < movies.length; index += CATALOG_SUMMARY_CHUNK) {
		const chunk = movies.slice(index, index + CATALOG_SUMMARY_CHUNK);
		const entries = chunk
			.map((movie) => catalogKey(movie.id, defaultMediaType(movie.mediaType)))
			.join(",");
		const summaries = await $fetch<CatalogUpdate[]>("/api/catalog/summaries", {
			query: { entries, language },
		});
		updates.push(...summaries);
	}
	return updates;
}

function watchCatalogRefresh(
	userId: () => string | null,
	movies: () => UserMovie[],
	refreshCatalog: (updates: CatalogUpdate[]) => Promise<void>,
) {
	const started = new Set<string>();
	watch(
		() => {
			const uid = userId();
			if (!uid || movies().length === 0) return null;
			return `${uid}:${catalogLanguageParam()}`;
		},
		(key) => {
			const uid = userId();
			const language = catalogLanguageParam();
			if (!key || !uid || started.has(key) || catalogRefreshIsFresh(uid, language)) {
				return;
			}
			if (!navigator.onLine) {
				return;
			}
			started.add(key);
			void (async () => {
				try {
					if (!navigator.onLine) {
						started.delete(key);
						return;
					}
					if (`${userId()}:${catalogLanguageParam()}` !== key) {
						started.delete(key);
						return;
					}
					const list = movies();
					if (list.length === 0) {
						started.delete(key);
						return;
					}
					const updates = await fetchCatalogSummaries(list, language);
					if (`${userId()}:${catalogLanguageParam()}` !== key) {
						started.delete(key);
						return;
					}
					await refreshCatalog(updates);
					if (`${userId()}:${catalogLanguageParam()}` !== key) {
						return;
					}
					localStorage.setItem(catalogRefreshKey(uid, language), String(Date.now()));
				} catch {
					started.delete(key);
				}
			})();
		},
		{ immediate: true },
	);
}

export function useUserDocument() {
	const nuxtApp = tryUseNuxtApp();
	const api =
		inject(userDocumentKey, null) ?? (nuxtApp ? userDocumentByApp().get(nuxtApp) : undefined) ?? null;
	if (!api) {
		throw new Error("User document is not available");
	}
	return api;
}