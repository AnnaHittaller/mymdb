import { describe, expect, it } from "vitest";
import { MAX_SHARED_LIST_MEMBERS, type SharedListActivityEvent } from "../../types/collab";
import type { UserList } from "../../types/list";
import type { UserMovie } from "../../types/movie";
import { ListCapError, ListCountCapError, MAX_CUSTOM_LISTS, MAX_LIST_TITLES } from "../user-document/listConstants";
import { hasListMembership } from "../user-document/listHelpers";
import { editorCollaborativeListsInSelection, planCollaborativeImport } from "./backupPlan";
import { appendSharedActivity, sharedActivityForUi, sharedJoinDecision } from "./caps";
import { cloneList } from "./cloneList";
import { convertCustomListToShared } from "./convertCustomList";
import { NotConvertibleListError } from "./errors";

const NOW = new Date("2026-01-15T12:00:00.000Z");

function addedItemId(event: SharedListActivityEvent | undefined): string | undefined {
	if (event?.type !== "item_added") return undefined;
	return event.itemId;
}

function custom(id: string, name = id): UserList {
	return {
		id,
		kind: "custom",
		name,
		renamable: true,
		createdAt: new Date("2024-01-01T00:00:00.000Z"),
	};
}

function movie(id: string, listId: string, joinedAt: string, extraListId?: string): UserMovie {
	return {
		id,
		mediaType: "movie",
		title: `Title ${id}`,
		rating: 7.5,
		poster: `/${id}.jpg`,
		seen: false,
		memberships: [
			{ listId, joinedAt: new Date(joinedAt) },
			...(extraListId ? [{ listId: extraListId, joinedAt: new Date(joinedAt) }] : []),
		],
	};
}

describe("convertCustomListToShared", () => {
	it("copies titles onto the shared document and strips that membership", () => {
		const horror = custom("horror", "Horror");
		const result = convertCustomListToShared({
			lists: [horror],
			movies: [
				movie("1", "horror", "2024-01-01T00:00:00.000Z", "my-movies"),
				movie("2", "horror", "2024-06-01T00:00:00.000Z"),
				movie("3", "my-movies", "2024-01-01T00:00:00.000Z"),
			],
			listId: "horror",
			ownerUid: "owner",
			ownerDisplayName: " Anna ",
			sharedListId: "shared-1",
			now: NOW,
		});

		expect(result.sharedList).toMatchObject({
			name: "Horror",
			ownerUid: "owner",
			memberUids: ["owner"],
			inviteTokenHash: null,
			activity: [],
			createdAt: NOW.toISOString(),
		});
		expect(result.sharedList.members.owner).toMatchObject({ role: "owner", displayName: "Anna" });
		expect(result.sharedList.items.map((item) => item.id)).toEqual(["2", "1"]);
		expect(result.sharedList.items[0]).toMatchObject({
			addedByUid: "owner",
			addedAt: "2024-06-01T00:00:00.000Z",
			poster: "/2.jpg",
		});
		expect(result.lists).toEqual([
			{
				kind: "shared",
				id: "horror",
				sharedListId: "shared-1",
				name: "Horror",
				renamable: false,
				createdAt: horror.createdAt,
			},
		]);
		const kept = result.movies.find((entry) => entry.id === "1");
		expect(kept?.memberships.map((membership) => membership.listId)).toEqual(["my-movies"]);
		const onlyOnList = result.movies.find((entry) => entry.id === "2");
		expect(onlyOnList?.memberships).toEqual([]);
		expect(hasListMembership(onlyOnList!, "horror")).toBe(false);
		expect(result.movies.find((entry) => entry.id === "3")?.memberships).toHaveLength(1);
	});

	it("refuses system lists, missing lists, and lists over the title cap", () => {
		const system: UserList = {
			id: "my-movies",
			kind: "system",
			name: "My movies",
			renamable: true,
			createdAt: new Date(0),
		};
		expect(() =>
			convertCustomListToShared({
				lists: [system],
				movies: [],
				listId: "my-movies",
				ownerUid: "owner",
				ownerDisplayName: "Anna",
				sharedListId: "shared-1",
				now: NOW,
			}),
		).toThrow(NotConvertibleListError);
		expect(() =>
			convertCustomListToShared({
				lists: [],
				movies: [],
				listId: "missing",
				ownerUid: "owner",
				ownerDisplayName: "Anna",
				sharedListId: "shared-1",
				now: NOW,
			}),
		).toThrow(NotConvertibleListError);

		const movies = Array.from({ length: MAX_LIST_TITLES + 1 }, (_, index) =>
			movie(String(index), "horror", "2024-01-01T00:00:00.000Z"),
		);
		expect(() =>
			convertCustomListToShared({
				lists: [custom("horror")],
				movies,
				listId: "horror",
				ownerUid: "owner",
				ownerDisplayName: "Anna",
				sharedListId: "shared-1",
				now: NOW,
			}),
		).toThrow(ListCapError);
	});
});

describe("cloneList", () => {
	it("creates a private list and trims titles past the cap", () => {
		const items = Array.from({ length: MAX_LIST_TITLES + 1 }, (_, index) => ({
			id: String(index + 1),
			mediaType: "movie" as const,
			title: `Title ${index + 1}`,
			poster: null,
			rating: 1,
		}));
		items.push({ ...items[0]!, id: "1" });
		const existing = movie("1", "other", "2024-01-01T00:00:00.000Z");
		const result = cloneList({
			lists: [custom("other")],
			movies: [existing],
			items,
			name: " Copy ",
			listId: "copy-1",
			now: NOW,
		});

		expect(result.skippedCap).toBe(1);
		expect(result.lists.at(-1)).toMatchObject({
			id: "copy-1",
			kind: "custom",
			name: "Copy",
			renamable: true,
		});
		const copied = result.movies.filter((entry) => hasListMembership(entry, "copy-1"));
		expect(copied).toHaveLength(MAX_LIST_TITLES);
		const first = result.movies.find((entry) => entry.id === "1");
		expect(first?.memberships.map((membership) => membership.listId).sort()).toEqual(["copy-1", "other"]);
		expect(first?.title).toBe(existing.title);
		const newest = first?.memberships.find((membership) => membership.listId === "copy-1")?.joinedAt;
		const second = result.movies
			.find((entry) => entry.id === "2")
			?.memberships.find((membership) => membership.listId === "copy-1")?.joinedAt;
		expect(newest!.getTime()).toBeGreaterThan(second!.getTime());
	});

	it("counts shared pointers toward the 50-list cap", () => {
		const lists: UserList[] = Array.from({ length: MAX_CUSTOM_LISTS }, (_, index) => ({
			id: `local-${index}`,
			kind: "shared",
			sharedListId: `shared-${index}`,
			name: `Shared ${index}`,
			renamable: false,
			createdAt: NOW,
		}));
		expect(() =>
			cloneList({
				lists,
				movies: [],
				items: [],
				name: "Another",
				listId: "copy-1",
				now: NOW,
			}),
		).toThrow(ListCountCapError);
	});

	it("rejects a blank name", () => {
		expect(() =>
			cloneList({
				lists: [],
				movies: [],
				items: [],
				name: "   ",
				listId: "copy-1",
				now: NOW,
			}),
		).toThrow("Invalid list name");
	});
});

describe("shared caps", () => {
	it("accepts until the member cap and stays idempotent", () => {
		const members = Array.from({ length: MAX_SHARED_LIST_MEMBERS }, (_, index) => `user-${index}`);
		expect(sharedJoinDecision(members, "user-0")).toBe("already-member");
		expect(sharedJoinDecision(members, "new")).toBe("full");
		expect(sharedJoinDecision(members.slice(0, -1), "new")).toBe("ok");
	});

	it("keeps the newest stored events and shows the last ten newest-first", () => {
		let activity = [] as ReturnType<typeof appendSharedActivity>;
		for (let index = 0; index < 60; index += 1) {
			activity = appendSharedActivity(activity, {
				type: "item_added",
				at: `2026-01-${String((index % 28) + 1).padStart(2, "0")}T00:00:00.000Z`,
				actorUid: "owner",
				actorDisplayName: "Anna",
				itemId: String(index),
				itemTitle: `Title ${index}`,
			});
		}
		expect(activity).toHaveLength(50);
		expect(addedItemId(activity[0])).toBe("10");
		expect(addedItemId(activity.at(-1))).toBe("59");
		const visible = sharedActivityForUi(activity);
		expect(visible).toHaveLength(10);
		expect(visible.map(addedItemId)).toEqual([
			"59",
			"58",
			"57",
			"56",
			"55",
			"54",
			"53",
			"52",
			"51",
			"50",
		]);
	});

	it("omits invite link rotations from the list UI", () => {
		const activity = [
			{
				type: "item_added" as const,
				at: "2026-01-01T00:00:00.000Z",
				actorUid: "owner",
				actorDisplayName: "Anna",
				itemId: "1",
				itemTitle: "One",
			},
			{
				type: "invite_rotated" as const,
				at: "2026-01-02T00:00:00.000Z",
				actorUid: "owner",
				actorDisplayName: "Anna",
			},
		];
		expect(sharedActivityForUi(activity).map((event) => event.type)).toEqual(["item_added"]);
	});
});

describe("collaborative backup plan", () => {
	const owned: UserList = {
		id: "local-owned",
		kind: "shared",
		sharedListId: "shared-owned",
		name: "Mine",
		renamable: false,
		createdAt: NOW,
	};
	const edited: UserList = {
		id: "local-edited",
		kind: "shared",
		sharedListId: "shared-edited",
		name: "Theirs",
		renamable: false,
		createdAt: NOW,
	};
	const owners = new Map([
		["shared-owned", "me"],
		["shared-edited", "them"],
	]);

	it("warns for collaborative lists the viewer does not own", () => {
		expect(
			editorCollaborativeListsInSelection(
				[owned, edited, custom("private")],
				["local-owned", "local-edited", "private"],
				owners,
				"me",
			).map((list) => list.id),
		).toEqual(["local-edited"]);
		expect(
			editorCollaborativeListsInSelection([edited], ["local-edited"], new Map(), "me").map((list) => list.id),
		).toEqual(["local-edited"]);
	});

	it("restores a reference pointer and forks an owner payload without writing the shared list", () => {
		expect(
			planCollaborativeImport({
				sharedListId: "shared-edited",
				items: null,
				viewerUid: "me",
				memberUids: ["them", "me"],
			}),
		).toEqual({ sharedListId: "shared-edited", cloneItems: null, pointer: "restore" });

		expect(
			planCollaborativeImport({
				sharedListId: "shared-edited",
				items: null,
				viewerUid: "me",
				memberUids: ["them"],
			}).pointer,
		).toBe("lost");

		expect(
			planCollaborativeImport({
				sharedListId: "shared-owned",
				items: null,
				viewerUid: "me",
				memberUids: null,
			}).pointer,
		).toBe("lost");

		const items = [{ id: "1", mediaType: "movie" as const, title: "One", poster: null, rating: 1 }];
		expect(
			planCollaborativeImport({
				sharedListId: "shared-owned",
				items,
				viewerUid: "me",
				memberUids: ["me"],
			}),
		).toEqual({ sharedListId: "shared-owned", cloneItems: items, pointer: "restore" });
	});
});
