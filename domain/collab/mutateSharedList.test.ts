import { describe, expect, it } from "vitest";
import { MAX_CUSTOM_LISTS, MAX_LIST_TITLES, ListCapError, ListCountCapError } from "../user-document/listConstants";
import type { UserList } from "../../types/list";
import type { SharedListDocument } from "../../types/collab";
import { CollabAccessError } from "./errors";
import {
	acceptSharedInvite,
	addSharedItem,
	assertCanDeleteSharedList,
	issueSharedInvite,
	kickSharedMember,
	leaveSharedList,
	removeSharedItem,
	renameSharedList,
	transferSharedOwnership,
} from "./mutateSharedList";
import { parseSharedList } from "./parseSharedList";
import {
	ensureSharedPointer,
	renameSharedPointer,
	sharedItemsAsUserMovies,
	sharedMembersInDisplayOrder,
	toCollaborativeListView,
	upsertActorLibraryTitle,
	withoutSharedPointer,
} from "./pointers";

const NOW = new Date("2026-03-01T12:00:00.000Z");
const AT = NOW.toISOString();

function shared(overrides: Partial<SharedListDocument> = {}): SharedListDocument {
	return {
		schemaVersion: 1,
		name: "Horror",
		ownerUid: "owner",
		memberUids: ["owner", "editor"],
		members: {
			owner: { displayName: "Anna", role: "owner", joinedAt: AT },
			editor: { displayName: "Ben", role: "editor", joinedAt: AT },
		},
		items: [],
		inviteTokenHash: "hash-1",
		activity: [],
		createdAt: AT,
		updatedAt: AT,
		...overrides,
	};
}

function expectCode(run: () => unknown, code: CollabAccessError["code"]) {
	try {
		run();
	} catch (error) {
		expect(error).toBeInstanceOf(CollabAccessError);
		expect((error as CollabAccessError).code).toBe(code);
		return;
	}
	throw new Error(`expected ${code}`);
}

describe("collaborative list access", () => {
	it("lets editors edit titles and items, and blocks owner-only actions", () => {
		const renamed = renameSharedList(shared(), "editor", "Night", NOW);
		expect(renamed.name).toBe("Night");
		expect(renamed.activity.at(-1)).toMatchObject({ type: "title_renamed", actorUid: "editor" });

		const added = addSharedItem(shared(), "shared-1", "editor", {
			id: "550",
			mediaType: "movie",
			title: "Fight Club",
			poster: "/fc.jpg",
			rating: 8.4,
		}, NOW);
		expect(added.items[0]).toMatchObject({ id: "550", addedByUid: "editor" });
		expect(added.activity.at(-1)?.type).toBe("item_added");
		expect(addSharedItem(added, "shared-1", "editor", {
			id: "550",
			mediaType: "movie",
			title: "Fight Club",
		}, NOW)).toBe(added);

		const removed = removeSharedItem(added, "owner", "550", "movie", NOW);
		expect(removed.items).toEqual([]);
		expect(removed.activity.at(-1)).toMatchObject({ type: "item_removed", itemTitle: "Fight Club" });

		expectCode(() => issueSharedInvite(shared(), "editor", "hash-2", NOW), "not_owner");
		expectCode(() => kickSharedMember(shared(), "editor", "owner", NOW), "not_owner");
		expectCode(() => transferSharedOwnership(shared(), "editor", "owner", false, NOW), "not_owner");
		expectCode(() => assertCanDeleteSharedList(shared(), "editor"), "not_owner");
		expectCode(() => leaveSharedList(shared(), "owner", NOW), "owner_cannot_leave");
		expectCode(() => renameSharedList(shared(), "stranger", "Night", NOW), "not_member");
	});

	it("fills the title cap and rejects a bad item", () => {
		const full = shared({
			items: Array.from({ length: MAX_LIST_TITLES }, (_, index) => ({
				id: String(index + 1),
				mediaType: "movie" as const,
				title: `Title ${index}`,
				poster: null,
				rating: null,
				addedAt: AT,
				addedByUid: "owner",
			})),
		});
		expect(() => addSharedItem(full, "shared-1", "owner", {
			id: "999",
			mediaType: "movie",
			title: "Extra",
		}, NOW)).toThrow(ListCapError);
		expectCode(() => addSharedItem(shared(), "shared-1", "owner", {
			id: "nope",
			mediaType: "movie",
			title: "Extra",
		}, NOW), "invalid_item");
	});

	it("issues one invite hash and rotates the next one", () => {
		const first = issueSharedInvite(shared({ inviteTokenHash: null }), "owner", "hash-a", NOW);
		expect(first.inviteTokenHash).toBe("hash-a");
		expect(first.activity).toEqual([]);
		const rotated = issueSharedInvite(first, "owner", "hash-b", NOW);
		expect(rotated.inviteTokenHash).toBe("hash-b");
		expect(rotated.activity.at(-1)?.type).toBe("invite_rotated");
	});

	it("accepts until the member cap and is idempotent for members", () => {
		const joined = acceptSharedInvite(shared(), {
			uid: "newbie",
			displayName: "Cara",
		}, "hash-1", NOW);
		expect(joined.alreadyMember).toBe(false);
		expect(joined.document.memberUids).toEqual(["owner", "editor", "newbie"]);
		expect(joined.document.members.newbie?.role).toBe("editor");
		expect(joined.document.activity.at(-1)?.type).toBe("member_joined");

		const again = acceptSharedInvite(joined.document, { uid: "newbie", displayName: "Cara" }, "hash-1", NOW);
		expect(again.alreadyMember).toBe(true);
		expect(again.document).toBe(joined.document);

		const full = shared({
			memberUids: ["owner", "a", "b", "c", "d", "e"],
		});
		expectCode(() => acceptSharedInvite(full, { uid: "newbie", displayName: "Cara" }, "hash-1", NOW), "member_cap");
		expectCode(() => acceptSharedInvite(shared(), { uid: "newbie", displayName: "Cara" }, "old", NOW), "invalid_invite");
	});

	it("kicks editors, lets them leave, and transfers ownership before a former owner leaves", () => {
		const kicked = kickSharedMember(shared(), "owner", "editor", NOW);
		expect(kicked.memberUids).toEqual(["owner"]);
		expect(kicked.members.editor).toBeUndefined();
		expect(kicked.activity.at(-1)).toMatchObject({ type: "member_removed", targetUid: "editor" });
		expectCode(() => kickSharedMember(shared(), "owner", "owner", NOW), "not_an_editor");

		const left = leaveSharedList(shared(), "editor", NOW);
		expect(left.memberUids).toEqual(["owner"]);
		expect(left.activity.at(-1)?.type).toBe("member_left");

		const transferred = transferSharedOwnership(shared(), "owner", "editor", false, NOW);
		expect(transferred.ownerUid).toBe("editor");
		expect(transferred.members.owner?.role).toBe("editor");
		expect(transferred.members.editor?.role).toBe("owner");

		const gone = transferSharedOwnership(shared(), "owner", "editor", true, NOW);
		expect(gone.ownerUid).toBe("editor");
		expect(gone.memberUids).toEqual(["editor"]);
		expect(gone.activity.map((event) => event.type)).toEqual(["ownership_transferred", "member_left"]);
		expectCode(() => transferSharedOwnership(shared(), "owner", "owner", false, NOW), "not_an_editor");
		expect(assertCanDeleteSharedList(shared(), "owner").uid).toBe("owner");
	});

	it("rejects a blank rename and keeps an unchanged title", () => {
		const document = shared();
		expect(renameSharedList(document, "owner", " Horror ", NOW)).toBe(document);
		expectCode(() => renameSharedList(document, "owner", "   ", NOW), "invalid_name");
	});
});

describe("collaborative pointers and library upsert", () => {
	it("adds a pointer until the list cap and removes it without touching other lists", () => {
		const created = ensureSharedPointer([], {
			sharedListId: "shared-1",
			name: "Horror",
			localId: "local-1",
			createdAt: NOW,
		});
		expect(created).toHaveLength(1);
		expect(ensureSharedPointer(created, {
			sharedListId: "shared-1",
			name: "Horror",
			localId: "other",
			createdAt: NOW,
		})).toBe(created);
		const renamed = renameSharedPointer(created, "shared-1", "Night");
		expect(renamed[0]).toMatchObject({ name: "Night", id: "local-1" });
		expect(withoutSharedPointer(renamed, "shared-1")).toEqual([]);
		expect(withoutSharedPointer(created, "missing")).toBe(created);

		const full: UserList[] = Array.from({ length: MAX_CUSTOM_LISTS }, (_, index) => ({
			id: `local-${index}`,
			kind: "custom",
			name: `List ${index}`,
			renamable: true,
			createdAt: NOW,
		}));
		expect(() => ensureSharedPointer(full, {
			sharedListId: "shared-2",
			name: "Another",
			localId: "local-new",
			createdAt: NOW,
		})).toThrow(ListCountCapError);
	});

	it("upserts a library row without a shared-list membership", () => {
		const movies = upsertActorLibraryTitle([], {
			id: "550",
			mediaType: "movie",
			title: "Fight Club",
			poster: "/fc.jpg",
			rating: 8,
		});
		expect(movies[0]?.memberships).toEqual([]);
		expect(upsertActorLibraryTitle(movies, {
			id: "550",
			mediaType: "movie",
			title: "Other",
		})).toBe(movies);
	});

	it("orders collaborative members with the owner first", () => {
		expect(sharedMembersInDisplayOrder(shared()).map((member) => member.uid)).toEqual(["owner", "editor"]);
		expect(sharedMembersInDisplayOrder({
			ownerUid: "owner",
			memberUids: ["late", "owner", "early"],
			members: {
				late: { displayName: "Late", role: "editor", joinedAt: "2026-03-02T00:00:00.000Z" },
				owner: { displayName: "Anna", role: "owner", joinedAt: "2026-03-01T00:00:00.000Z" },
				early: { displayName: "Early", role: "editor", joinedAt: "2026-03-01T12:00:00.000Z" },
			},
		}).map((member) => member.uid)).toEqual(["owner", "early", "late"]);
	});

	it("maps shared items to library cards without memberships", () => {
		expect(sharedItemsAsUserMovies([{
			id: "550",
			mediaType: "movie",
			title: "Fight Club",
			poster: "/fc.jpg",
			rating: 8.4,
			addedAt: AT,
			addedByUid: "owner",
		}])).toEqual([{
			id: "550",
			mediaType: "movie",
			title: "Fight Club",
			rating: 8.4,
			poster: "/fc.jpg",
			seen: false,
			memberships: [],
			timestamp: NOW,
		}]);
	});
});

describe("parseSharedList", () => {
	it("keeps a valid document and drops a broken one", () => {
		const document = shared({
			items: [{
				id: "550",
				mediaType: "movie",
				title: "Fight Club",
				poster: null,
				rating: 8,
				addedAt: AT,
				addedByUid: "owner",
			}],
			activity: [{ type: "invite_rotated", at: AT, actorUid: "owner", actorDisplayName: "Anna" }],
		});
		expect(parseSharedList(document)).toEqual(document);
		expect(parseSharedList({ ...document, schemaVersion: 2 })).toBeNull();
		expect(parseSharedList({ ...document, memberUids: ["editor"] })).toBeNull();
		expect(toCollaborativeListView("shared-1", document)).not.toHaveProperty("inviteTokenHash");
	});
});
