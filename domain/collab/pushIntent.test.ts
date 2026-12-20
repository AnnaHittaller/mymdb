import { describe, expect, it } from "vitest";
import { SHARED_LIST_ACTIVITY_STORE_LIMIT, type SharedListDocument } from "../../types/collab";
import {
	acceptSharedInvite,
	addSharedItem,
	issueSharedInvite,
	kickSharedMember,
	transferSharedOwnership,
} from "./mutateSharedList";
import { collabPushBody, collabPushIntent, collabPushPath, collabPushSkipReason, collabPushTitle } from "./pushIntent";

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

function t(key: string, params?: Record<string, string>): string {
	return `${key}:${JSON.stringify(params ?? {})}`;
}

describe("collabPushIntent", () => {
	it("skips unchanged writes and invite rotation", () => {
		const before = shared();
		expect(collabPushIntent({
			sharedListId: "list-1",
			actorUid: "owner",
			before,
			write: "unchanged",
			now: NOW,
		})).toBeNull();
		const rotated = issueSharedInvite(before, "owner", "hash-2", NOW);
		expect(collabPushIntent({
			sharedListId: "list-1",
			actorUid: "owner",
			before,
			write: rotated,
			now: NOW,
		})).toBeNull();
		const first = issueSharedInvite(shared({ inviteTokenHash: null }), "owner", "hash-2", NOW);
		expect(collabPushIntent({
			sharedListId: "list-1",
			actorUid: "owner",
			before: shared({ inviteTokenHash: null }),
			write: first,
			now: NOW,
		})).toBeNull();
		expect(collabPushSkipReason({
			actorUid: "owner",
			before,
			write: "unchanged",
		})).toBe("unchanged");
		expect(collabPushSkipReason({
			actorUid: "owner",
			before,
			write: rotated,
		})).toBe("no_new_activity");
	});

	it("reports no recipients when the actor is the only member", () => {
		const before = shared({
			memberUids: ["owner"],
			members: {
				owner: { displayName: "Anna", role: "owner", joinedAt: AT },
			},
		});
		const after = addSharedItem(before, "list-1", "owner", {
			id: "550",
			mediaType: "movie",
			title: "Fight Club",
			poster: null,
			rating: null,
		}, NOW);
		expect(collabPushIntent({
			sharedListId: "list-1",
			actorUid: "owner",
			before,
			write: after,
			now: NOW,
		})).toBeNull();
		expect(collabPushSkipReason({
			actorUid: "owner",
			before,
			write: after,
		})).toBe("no_recipients");
	});

	it("excludes the actor on an item add", () => {
		const before = shared();
		const after = addSharedItem(before, "list-1", "editor", {
			id: "550",
			mediaType: "movie",
			title: "Fight Club",
			poster: null,
			rating: null,
		}, NOW);
		const intent = collabPushIntent({
			sharedListId: "list-1",
			actorUid: "editor",
			before,
			write: after,
			now: NOW,
		});
		expect(intent?.recipients).toEqual(["owner"]);
		expect(intent?.eventType).toBe("item_added");
		expect(collabPushSkipReason({
			actorUid: "editor",
			before,
			write: after,
		})).toBeNull();
		expect(collabPushTitle(intent!.listName)).toBe("«Horror»");
		expect(collabPushPath(intent!, "owner")).toBe("/lists/c/list-1");
		expect(collabPushBody(intent!, "owner", t)).toContain("Fight Club");
		expect(collabPushBody(intent!, "owner", t, { "movie:550": "Harcosok klubja" })).toContain("Harcosok klubja");
	});

	it("notifies the kicked user with a different path and body", () => {
		const before = shared({
			memberUids: ["owner", "editor", "third"],
			members: {
				owner: { displayName: "Anna", role: "owner", joinedAt: AT },
				editor: { displayName: "Ben", role: "editor", joinedAt: AT },
				third: { displayName: "Cara", role: "editor", joinedAt: AT },
			},
		});
		const after = kickSharedMember(before, "owner", "editor", NOW);
		const intent = collabPushIntent({
			sharedListId: "list-1",
			actorUid: "owner",
			before,
			write: after,
			now: NOW,
		});
		expect(intent?.recipients.sort()).toEqual(["editor", "third"]);
		expect(intent?.removedUids).toEqual(["editor"]);
		expect(collabPushPath(intent!, "editor")).toBe("/lists");
		expect(collabPushPath(intent!, "third")).toBe("/lists/c/list-1");
		expect(collabPushBody(intent!, "editor", t)).toContain("activityMemberRemovedYou");
		expect(collabPushBody(intent!, "third", t)).toContain("activityMemberRemoved");
	});

	it("builds delete from the pre-delete snapshot", () => {
		const before = shared();
		const intent = collabPushIntent({
			sharedListId: "list-1",
			actorUid: "owner",
			before,
			write: "delete",
			now: NOW,
		});
		expect(intent?.eventType).toBe("list_deleted");
		expect(intent?.openHome).toBe(true);
		expect(intent?.recipients).toEqual(["editor"]);
		expect(intent?.listName).toBe("Horror");
		expect(collabPushPath(intent!, "editor")).toBe("/lists");
		expect(before.activity).toEqual([]);
	});

	it("collapses transfer-and-leave into one notification", () => {
		const before = shared();
		const after = transferSharedOwnership(before, "owner", "editor", true, NOW);
		const intent = collabPushIntent({
			sharedListId: "list-1",
			actorUid: "owner",
			before,
			write: after,
			now: NOW,
		});
		expect(intent?.eventType).toBe("transfer_and_leave");
		expect(intent?.recipients).toEqual(["editor"]);
		expect(intent?.transferLeave).toEqual({ from: "Anna", to: "Ben", name: "Anna" });
		expect(collabPushBody(intent!, "editor", t)).toContain("activityTransferAndLeave");
	});

	it("keeps a plain ownership transfer as one activity line", () => {
		const before = shared();
		const after = transferSharedOwnership(before, "owner", "editor", false, NOW);
		const intent = collabPushIntent({
			sharedListId: "list-1",
			actorUid: "owner",
			before,
			write: after,
			now: NOW,
		});
		expect(intent?.eventType).toBe("ownership_transferred");
		expect(intent?.recipients).toEqual(["editor"]);
		expect(intent?.transferLeave).toBeUndefined();
	});

	it("excludes the person who just joined", () => {
		const before = shared();
		const accepted = acceptSharedInvite(before, { uid: "new", displayName: "Cara" }, "hash-1", NOW);
		const intent = collabPushIntent({
			sharedListId: "list-1",
			actorUid: "new",
			before,
			write: accepted.document,
			now: NOW,
		});
		expect(intent?.recipients).toEqual(["owner", "editor"]);
		expect(intent?.eventType).toBe("member_joined");
	});

	it("still sees the newest add after the activity store cap", () => {
		let doc = shared();
		for (let index = 0; index < SHARED_LIST_ACTIVITY_STORE_LIMIT; index++) {
			doc = addSharedItem(doc, "list-1", "editor", {
				id: String(index + 1),
				mediaType: "movie",
				title: `Title ${index}`,
				poster: null,
				rating: null,
			}, NOW);
		}
		const before = doc;
		const after = addSharedItem(before, "list-1", "editor", {
			id: "999",
			mediaType: "movie",
			title: "Last",
			poster: null,
			rating: null,
		}, NOW);
		const intent = collabPushIntent({
			sharedListId: "list-1",
			actorUid: "editor",
			before,
			write: after,
			now: NOW,
		});
		expect(intent?.activityEvent).toMatchObject({ type: "item_added", itemTitle: "Last" });
		expect(after.activity).toHaveLength(SHARED_LIST_ACTIVITY_STORE_LIMIT);
	});
});
