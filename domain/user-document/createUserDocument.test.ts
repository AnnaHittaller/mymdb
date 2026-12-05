import { describe, expect, it } from "vitest";
import { createUserDocument } from "./createUserDocument";
import { createMemoryUserDocumentStore } from "./memoryStore";
import type { UserDocumentData } from "./types";
import type { UserMovie } from "../../types/movie";
import { ListCapError, ListCountCapError, MY_MOVIES_LIST_ID, WATCH_NEXT_LIST_ID } from "./listConstants";
import { defaultSystemLists, migrateUserDocumentV2 } from "./migrateV2";

function movie(id: string, overrides: Partial<UserMovie> = {}): UserMovie {
	const joinedAt = new Date("2024-01-01T00:00:00.000Z");
	return {
		id,
		mediaType: "movie" as const,
		title: `Movie ${id}`,
		rating: 7,
		poster: `/poster-${id}.jpg`,
		seen: false,
		memberships: [{ listId: MY_MOVIES_LIST_ID, joinedAt }],
		...overrides,
	};
}

function user(movies: UserMovie[] = []): UserDocumentData {
	return migrateUserDocumentV2({
		uid: "user-1",
		username: "anna",
		email: "anna@example.com",
		theme: "emerald",
		lists: defaultSystemLists(),
		movies,
		catalogPrefs: {
			region: null,
			movieGenreIds: [],
			tvGenreIds: [],
			watchProviderIds: [],
			keywordIds: [],
		},
	});
}

const payload = (id: string, overrides: Partial<UserMovie> = {}) => ({
	id,
	mediaType: "movie" as const,
	title: `Movie ${id}`,
	rating: 7,
	poster: `/poster-${id}.jpg`,
	seen: false,
	...overrides,
});

describe("user document", () => {
	it("stores catalog recommendation prefs", async () => {
		const document = createUserDocument(createMemoryUserDocumentStore(user()));
		expect(document.catalogPrefs()).toEqual({
			region: null,
			movieGenreIds: [],
			tvGenreIds: [],
			watchProviderIds: [],
			keywordIds: [],
		});
		await document.setCatalogPrefs({
			region: "DE",
			movieGenreIds: [28, 12],
			tvGenreIds: [10759],
		});
		expect(document.catalogPrefs()).toEqual({
			region: "DE",
			movieGenreIds: [28, 12],
			tvGenreIds: [10759],
			watchProviderIds: [],
			keywordIds: [],
		});
	});

	it("stores trigger warning prefs", async () => {
		const document = createUserDocument(createMemoryUserDocumentStore(user()));
		expect(document.triggerWarningPrefs()).toEqual({ topicIds: [] });
		await document.setTriggerWarningPrefs({ topicIds: [153, 42] });
		expect(document.triggerWarningPrefs()).toEqual({ topicIds: [153, 42] });
	});

	it("exposes lists, movies in list, and membership", () => {
		const document = createUserDocument(
			createMemoryUserDocumentStore(
				user([
					movie("older", {
						memberships: [
							{ listId: MY_MOVIES_LIST_ID, joinedAt: new Date("2024-01-01T00:00:00.000Z") },
							{ listId: WATCH_NEXT_LIST_ID, joinedAt: new Date("2024-01-01T00:00:00.000Z") },
						],
					}),
					movie("newer", {
						memberships: [
							{ listId: MY_MOVIES_LIST_ID, joinedAt: new Date("2024-06-01T00:00:00.000Z") },
							{ listId: WATCH_NEXT_LIST_ID, joinedAt: new Date("2024-06-01T00:00:00.000Z") },
						],
					}),
					movie("saved"),
				]),
			),
		);

		expect(document.moviesInList(MY_MOVIES_LIST_ID).map((entry) => entry.id)).toEqual([
			"newer",
			"older",
			"saved",
		]);
		expect(document.watchNext().map((entry) => entry.id)).toEqual(["newer", "older"]);
		expect(document.isInList(MY_MOVIES_LIST_ID, "saved")).toBe(true);
		expect(document.isInList(MY_MOVIES_LIST_ID, "missing")).toBe(false);
	});

	it("toggles my movies via setMyMovies", async () => {
		const document = createUserDocument(createMemoryUserDocumentStore(user()));

		await document.setMyMovies(payload("a"), true);

		expect(document.isInMyMovies("a")).toBe(true);
		await document.setMyMovies(payload("a"), false);
		expect(document.isInMyMovies("a")).toBe(false);
		expect(document.movies()).toEqual([]);
	});

	it("marks a title seen without adding it to a list", async () => {
		const document = createUserDocument(createMemoryUserDocumentStore(user()));
		const listsBefore = document.lists();

		await document.setSeen(payload("550"), true);

		expect(document.isSeen("550")).toBe(true);
		expect(document.seenKeys()).toEqual(["movie:550"]);
		expect(document.movies()).toEqual([]);
		expect(document.lists()).toEqual(listsBefore);
		expect(document.isOnAnyList("550")).toBe(false);

		await document.setSeen(payload("550"), false);

		expect(document.isSeen("550")).toBe(false);
		expect(document.seenKeys()).toEqual([]);
		expect(document.movies()).toEqual([]);
	});

	it("keeps a seen mark when the title leaves its last list", async () => {
		const document = createUserDocument(createMemoryUserDocumentStore(user()));

		await document.setSeen(payload("550"), true);
		await document.setMyMovies(payload("550"), true);
		await document.setMyMovies(payload("550"), false);

		expect(document.movies()).toEqual([]);
		expect(document.isSeen("550")).toBe(true);
		expect(document.isInMyMovies("550")).toBe(false);
	});

	it("distinguishes seen movie and tv ids", async () => {
		const document = createUserDocument(createMemoryUserDocumentStore(user()));

		await document.setSeen(payload("42"), true);
		await document.setSeen({ ...payload("42"), mediaType: "tv" }, true);

		expect(document.isSeen("42", "movie")).toBe(true);
		expect(document.isSeen("42", "tv")).toBe(true);
		expect(document.seenKeys()).toEqual(["movie:42", "tv:42"]);
	});

	it("toggles watch next via setWatchNext", async () => {
		const document = createUserDocument(createMemoryUserDocumentStore(user()));

		await document.setWatchNext(payload("a"), true);

		expect(document.isInWatchNext("a")).toBe(true);
		await document.setWatchNext(payload("a"), false);
		expect(document.isInWatchNext("a")).toBe(false);
		expect(document.isInMyMovies("a")).toBe(false);
	});

	it("toggles watch next via toggleListMembership without adding my movies", async () => {
		const document = createUserDocument(createMemoryUserDocumentStore(user()));

		await document.toggleListMembership(WATCH_NEXT_LIST_ID, payload("a"));

		expect(document.isInList(WATCH_NEXT_LIST_ID, "a")).toBe(true);
		expect(document.isInMyMovies("a")).toBe(false);
	});

	it("treats the same numeric id as different entries for movie vs tv", async () => {
		const document = createUserDocument(createMemoryUserDocumentStore(user()));
		await document.setMyMovies(payload("42", { title: "Film 42" }), true);
		await document.setMyMovies(
			{ ...payload("42", { title: "Show 42" }), mediaType: "tv" },
			true,
		);

		expect(document.movies()).toHaveLength(2);
		expect(document.isInMyMovies("42", "movie")).toBe(true);
		expect(document.isInMyMovies("42", "tv")).toBe(true);
		await document.removeFromList(MY_MOVIES_LIST_ID, "42", "movie");
		expect(document.isInMyMovies("42", "movie")).toBe(false);
		expect(document.isInMyMovies("42", "tv")).toBe(true);
	});

	it("rejects add when list is at cap", async () => {
		const movies: UserMovie[] = [];
		for (let i = 0; i < 200; i++) {
			movies.push(movie(String(i)));
		}
		const document = createUserDocument(createMemoryUserDocumentStore(user(movies)));

		await expect(document.setMyMovies(payload("new"), true)).rejects.toBeInstanceOf(ListCapError);
	});

	it("creates and deletes a custom list", async () => {
		const document = createUserDocument(createMemoryUserDocumentStore(user()));

		await document.createList("Horror");
		const custom = document.lists().find((list) => list.kind === "custom");
		expect(custom?.name).toBe("Horror");

		await document.toggleListMembership(custom!.id, payload("a"));
		expect(document.isInList(custom!.id, "a")).toBe(true);

		await document.deleteList(custom!.id);
		expect(document.lists().filter((l) => l.kind === "custom")).toHaveLength(0);
		expect(document.isInList(custom!.id, "a")).toBe(false);
	});

	it("stores a custom list display order for home and lists", async () => {
		const document = createUserDocument(createMemoryUserDocumentStore(user()));
		await document.createList("Horror");
		await document.createList("Comedy");
		const [horror, comedy] = document.lists().filter((list) => list.kind === "custom");
		await document.setListOrder([
			comedy!.id,
			horror!.id,
			MY_MOVIES_LIST_ID,
			WATCH_NEXT_LIST_ID,
		]);
		expect(document.lists().map((list) => list.id)).toEqual([
			comedy!.id,
			horror!.id,
			MY_MOVIES_LIST_ID,
			WATCH_NEXT_LIST_ID,
		]);
		const defaultOrder = document.listsForPicker().map((list) => list.id);
		expect(defaultOrder.indexOf(horror!.id)).toBeLessThan(defaultOrder.indexOf(comedy!.id));

		await document.createList("Sci-Fi");
		const sciFi = document.lists().find((list) => list.name === "Sci-Fi");
		expect(document.lists().map((list) => list.id)).toEqual([
			comedy!.id,
			horror!.id,
			MY_MOVIES_LIST_ID,
			WATCH_NEXT_LIST_ID,
			sciFi!.id,
		]);

		await document.deleteList(horror!.id);
		expect(document.lists().map((list) => list.id)).toEqual([
			comedy!.id,
			MY_MOVIES_LIST_ID,
			WATCH_NEXT_LIST_ID,
			sciFi!.id,
		]);
	});

	it("counts collaborative pointers toward the list cap and will not delete them locally", async () => {
		const shared = {
			id: "local-shared",
			kind: "shared" as const,
			sharedListId: "shared-1",
			name: "Together",
			renamable: false as const,
			createdAt: new Date("2024-04-01T00:00:00.000Z"),
		};
		const lists = [
			...defaultSystemLists(),
			shared,
			...Array.from({ length: 49 }, (_, index) => ({
				id: `custom-${index}`,
				kind: "custom" as const,
				name: `List ${index}`,
				renamable: true,
				createdAt: new Date("2024-05-01T00:00:00.000Z"),
			})),
		];
		const document = createUserDocument(
			createMemoryUserDocumentStore(migrateUserDocumentV2({ ...user(), lists })),
		);

		await expect(document.createList("One more")).rejects.toBeInstanceOf(ListCountCapError);
		await document.deleteList(shared.id);
		await document.toggleListMembership(shared.id, payload("a"));
		expect(document.listById(shared.id)?.kind).toBe("shared");
		expect(document.listBySharedListId("shared-1")?.id).toBe(shared.id);
		expect(document.listBySharedListId("missing")).toBeUndefined();
		expect(document.movies()).toHaveLength(0);
	});

	it("refreshes poster and keeps memberships", async () => {
		const saved = movie("a", {
			memberships: [
				{ listId: MY_MOVIES_LIST_ID, joinedAt: new Date("2024-01-01T00:00:00.000Z") },
				{ listId: WATCH_NEXT_LIST_ID, joinedAt: new Date("2024-01-01T00:00:00.000Z") },
			],
			seen: true,
		});
		const document = createUserDocument(createMemoryUserDocumentStore(user([saved, movie("b")])));

		await document.refreshCatalog([
			{ id: "a", title: "Updated title", rating: 8.24, poster: "/updated.jpg", genres: [] },
		]);

		const updated = document.movies().find((entry) => entry.id === "a");
		expect(updated).toMatchObject({
			title: "Updated title",
			rating: 8.24,
			poster: "/updated.jpg",
			seen: true,
		});
		expect(updated?.memberships).toHaveLength(2);
	});

	it("applies a media type hint without changing memberships", async () => {
		const document = createUserDocument(
			createMemoryUserDocumentStore(
				user([
					{
						...movie("1396", { title: "Breaking Bad" }),
						mediaType: undefined,
						memberships: [{ listId: MY_MOVIES_LIST_ID, joinedAt: new Date() }],
					},
					movie("550", { title: "Fight Club" }),
				]),
			),
		);

		await document.repairWatchlist([{ id: "1396", mediaType: "tv" }]);

		expect(document.movies().find((entry) => entry.id === "1396")?.mediaType).toBe("tv");
	});

	it("rejects commands when there is no user document", async () => {
		const document = createUserDocument(createMemoryUserDocumentStore(null));

		await expect(document.setMyMovies(payload("a"), true)).rejects.toThrow("No user document");
		await expect(document.toggleListMembership(MY_MOVIES_LIST_ID, payload("a"))).rejects.toThrow(
			"No user document",
		);
		expect(document.movies()).toEqual([]);
		expect(document.watchNext()).toEqual([]);
	});
});
