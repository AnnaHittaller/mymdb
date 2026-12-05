import { describe, expect, it } from "vitest";
import type { SharedUserList, UserList } from "../../types/list";
import { LEGACY_FAVORITES_LIST_ID, MY_MOVIES_LIST_ID, WATCH_NEXT_LIST_ID } from "./listConstants";
import {
	findListByPathSegment,
	isCollaborativeListId,
	listPath,
	listsInDefaultOrder,
	listsInUserDisplayOrder,
	normalizeListOrder,
	slugifyListTitle,
} from "./listHelpers";

function list(overrides: {
	id: string;
	name: string;
	kind?: "system" | "custom";
	renamable?: boolean;
	createdAt?: Date;
}): UserList {
	const kind = overrides.kind ?? "custom";
	return {
		id: overrides.id,
		name: overrides.name,
		kind,
		renamable: overrides.renamable ?? kind === "custom",
		createdAt: overrides.createdAt ?? new Date("2024-06-01T00:00:00.000Z"),
	};
}

const system: UserList[] = [
	list({
		id: WATCH_NEXT_LIST_ID,
		kind: "system",
		name: "Watch next",
		renamable: false,
		createdAt: new Date(0),
	}),
	list({
		id: MY_MOVIES_LIST_ID,
		kind: "system",
		name: "My movies",
		renamable: true,
		createdAt: new Date(0),
	}),
];

describe("list order", () => {
	const older = list({
		id: "uuid-a",
		name: "A",
		createdAt: new Date("2024-01-01T00:00:00.000Z"),
	});
	const newer = list({
		id: "uuid-b",
		name: "B",
		createdAt: new Date("2024-02-01T00:00:00.000Z"),
	});
	const all = [...system, older, newer];

	it("keeps a system list in a saved middle position", () => {
		expect(
			listsInUserDisplayOrder(all, [
				newer.id,
				MY_MOVIES_LIST_ID,
				older.id,
				WATCH_NEXT_LIST_ID,
			]).map((entry) => entry.id),
		).toEqual([newer.id, MY_MOVIES_LIST_ID, older.id, WATCH_NEXT_LIST_ID]);
	});

	it("drops deleted ids and appends missing lists in default order", () => {
		expect(normalizeListOrder(all, [older.id, "ghost", newer.id])).toEqual([
			older.id,
			newer.id,
			WATCH_NEXT_LIST_ID,
			MY_MOVIES_LIST_ID,
		]);
		expect(listsInUserDisplayOrder(all, [older.id, "ghost", newer.id]).map((entry) => entry.id)).toEqual(
			[older.id, newer.id, WATCH_NEXT_LIST_ID, MY_MOVIES_LIST_ID],
		);
	});

	it("uses default order when no saved order exists", () => {
		expect(listsInUserDisplayOrder(all).map((entry) => entry.id)).toEqual([
			WATCH_NEXT_LIST_ID,
			MY_MOVIES_LIST_ID,
			older.id,
			newer.id,
		]);
		expect(listsInDefaultOrder(all).map((entry) => entry.id)).toEqual([
			WATCH_NEXT_LIST_ID,
			MY_MOVIES_LIST_ID,
			older.id,
			newer.id,
		]);
	});
});

describe("slugifyListTitle", () => {
	it("lowercases and hyphenates the title", () => {
		expect(slugifyListTitle("Weekend Horror")).toBe("weekend-horror");
		expect(slugifyListTitle("  Ångest & Co. ")).toBe("angest-co");
	});
});

describe("list paths", () => {
	it("uses the title slug for custom lists and the id for system lists", () => {
		const horror = list({ id: "uuid-horror", name: "Weekend Horror" });
		const lists = [...system, horror];
		expect(listPath(horror, lists)).toBe("/lists/weekend-horror");
		expect(listPath(system[0]!, lists)).toBe("/lists/watch-next");
		expect(listPath(system[1]!, lists)).toBe("/lists/my-movies");
	});

	it("resolves legacy favorites slug", () => {
		expect(findListByPathSegment(system, LEGACY_FAVORITES_LIST_ID)?.id).toBe(MY_MOVIES_LIST_ID);
	});

	it("gives the older list the bare slug when titles collide", () => {
		const older = list({
			id: "uuid-a",
			name: "Sci-Fi",
			createdAt: new Date("2024-01-01T00:00:00.000Z"),
		});
		const newer = list({
			id: "uuid-b",
			name: "Sci Fi",
			createdAt: new Date("2024-02-01T00:00:00.000Z"),
		});
		const lists = [...system, newer, older];
		expect(listPath(older, lists)).toBe("/lists/sci-fi");
		expect(listPath(newer, lists)).toBe("/lists/sci-fi-2");
	});

	it("avoids system list paths", () => {
		const custom = list({ id: "uuid-mm", name: "My movies" });
		expect(listPath(custom, [...system, custom])).toBe("/lists/my-movies-2");
	});

	it("resolves a slug and a legacy id", () => {
		const horror = list({ id: "884de2b4-8cb5-4f1d-a043-fe98f5ac1e05", name: "Weekend Horror" });
		const lists = [...system, horror];
		expect(findListByPathSegment(lists, "weekend-horror")?.id).toBe(horror.id);
		expect(findListByPathSegment(lists, horror.id)?.id).toBe(horror.id);
		expect(findListByPathSegment(lists, "missing")).toBeUndefined();
	});

	it("falls back to the id when the title has no slug characters", () => {
		const custom = list({ id: "uuid-emoji", name: "🎬" });
		expect(listPath(custom, [...system, custom])).toBe("/lists/uuid-emoji");
	});

	it("routes a collaborative pointer by shared id and leaves custom slugs alone", () => {
		const shared: SharedUserList = {
			id: "local-shared",
			kind: "shared",
			sharedListId: "shared-1",
			name: "Weekend Horror",
			renamable: false,
			createdAt: new Date("2024-03-01T00:00:00.000Z"),
		};
		const custom = list({ id: "uuid-horror", name: "Weekend Horror" });
		const lists = [...system, shared, custom];
		expect(listPath(shared, lists)).toBe("/lists/c/shared-1");
		expect(listPath(custom, lists)).toBe("/lists/weekend-horror-2");
		expect(isCollaborativeListId("shared-1")).toBe(false);
		expect(isCollaborativeListId("3b8a0c2e-4d11-4f6a-9c1e-2a7b5d8e1f00")).toBe(true);
		expect(listsInDefaultOrder(lists).map((entry) => entry.id)).toEqual([
			WATCH_NEXT_LIST_ID,
			MY_MOVIES_LIST_ID,
			shared.id,
			custom.id,
		]);
	});

	it("resolves a converted list by its former title slug", () => {
		const shared: SharedUserList = {
			id: "local-test",
			kind: "shared",
			sharedListId: "708bc27f-abc4-4219-aeee-9ad9b8f34f18",
			name: "Test list",
			renamable: false,
			createdAt: new Date("2024-06-01T00:00:00.000Z"),
		};
		const lists = [...system, shared];
		expect(findListByPathSegment(lists, "test-list")).toEqual(shared);
		expect(listPath(shared, lists)).toBe("/lists/c/708bc27f-abc4-4219-aeee-9ad9b8f34f18");
	});
});