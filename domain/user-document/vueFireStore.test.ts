import { describe, expect, it } from "vitest";
import { MY_MOVIES_LIST_ID, WATCH_NEXT_LIST_ID } from "./listConstants";
import { serializeUserDocument, toStoredList, toUserDocument } from "./vueFireStore";

describe("toUserDocument", () => {
	it("keeps an explicit tv type and leaves an untyped row untyped", () => {
		const doc = toUserDocument(
			{
				uid: "user-1",
				username: "anna",
				email: "a@example.com",
				theme: "emerald",
				movies: [
					{
						id: "1396",
						mediaType: "tv",
						title: "Breaking Bad",
						rating: 8.9,
						poster: "/bb.jpg",
						seen: false,
						next: false,
						timestamp: "2026-01-01T00:00:00.000Z",
					},
					{
						id: "550",
						title: "Fight Club",
						rating: 8.4,
						poster: "/fc.jpg",
						seen: false,
						next: true,
						timestamp: "2026-02-01T00:00:00.000Z",
					},
				],
			},
			"user-1",
		);

		expect(doc?.movies.find((movie) => movie.id === "1396")?.mediaType).toBe("tv");
		expect(doc?.movies.find((movie) => movie.id === "550")?.mediaType).toBeUndefined();
		const fightClub = doc?.movies.find((movie) => movie.id === "550");
		expect(fightClub?.memberships.map((m) => m.listId).sort()).toEqual(
			[MY_MOVIES_LIST_ID, WATCH_NEXT_LIST_ID].sort(),
		);
	});

	it("keeps valid seen keys and drops the rest", () => {
		const doc = toUserDocument(
			{
				uid: "user-1",
				username: "anna",
				email: "a@example.com",
				theme: "emerald",
				movies: [],
				seenKeys: ["movie:550", "tv:1396", "movie:550", "later", 7],
			},
			"user-1",
		);

		expect(doc?.seenKeys).toEqual(["movie:550", "tv:1396"]);
	});

	it("round-trips a collaborative pointer and drops one without a shared id", () => {
		const createdAt = new Date("2024-04-01T00:00:00.000Z");
		const doc = toUserDocument(
			{
				uid: "user-1",
				username: "anna",
				email: "a@example.com",
				theme: "emerald",
				movies: [],
				lists: [
					{
						id: "local-shared",
						kind: "shared",
						sharedListId: "shared-1",
						name: "Together",
						renamable: false,
						createdAt: createdAt.toISOString(),
					},
					{
						id: "broken",
						kind: "shared",
						name: "Missing",
						createdAt: createdAt.toISOString(),
					},
				],
			},
			"user-1",
		);
		const shared = doc?.lists.find((list) => list.id === "local-shared");
		expect(shared).toMatchObject({
			kind: "shared",
			sharedListId: "shared-1",
			renamable: false,
		});
		expect(doc?.lists.some((list) => list.id === "broken")).toBe(false);
		expect(shared && toStoredList(shared)).toMatchObject({
			kind: "shared",
			sharedListId: "shared-1",
		});
	});

	it("keeps an explicit push preference and omits one that was never set", () => {
		const base = {
			uid: "user-1",
			username: "anna",
			email: "a@example.com",
			theme: "emerald",
			movies: [],
		};
		const absent = toUserDocument(base, "user-1");
		expect(absent?.collabPushEnabled).toBeUndefined();
		expect(serializeUserDocument(absent!).collabPushEnabled).toBeUndefined();

		const declined = toUserDocument({ ...base, collabPushEnabled: false }, "user-1");
		expect(declined?.collabPushEnabled).toBe(false);
		expect(serializeUserDocument(declined!).collabPushEnabled).toBe(false);

		const enabled = toUserDocument({ ...base, collabPushEnabled: true }, "user-1");
		expect(serializeUserDocument(enabled!).collabPushEnabled).toBe(true);
	});
});
