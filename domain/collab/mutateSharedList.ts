import type { MediaType } from "../../types/catalog";
import type {
	SharedListActivityEvent,
	SharedListDocument,
	SharedListItem,
	SharedListMember,
} from "../../types/collab";
import { catalogKey } from "../../utils/catalogKey";
import { ListCapError, MAX_LIST_NAME_LENGTH, MAX_LIST_TITLES, MIN_LIST_NAME_LENGTH } from "../user-document/listConstants";
import { appendSharedActivity, sharedJoinDecision } from "./caps";
import { CollabAccessError } from "./errors";

export type CollabActor = {
	uid: string;
	displayName: string;
};

export type SharedItemInput = {
	id: string;
	mediaType: MediaType;
	title: string;
	poster?: string | null;
	rating?: number | null;
};

export function memberActor(document: SharedListDocument, uid: string): CollabActor {
	if (!document.memberUids.includes(uid)) {
		throw new CollabAccessError("not_member", "List not found.");
	}
	const stored = document.members[uid]?.displayName?.trim();
	return { uid, displayName: stored || "MyMDb user" };
}

export function assertOwner(document: SharedListDocument, uid: string): CollabActor {
	const actor = memberActor(document, uid);
	if (document.ownerUid !== uid) {
		throw new CollabAccessError("not_owner", "Only the owner can do that.");
	}
	return actor;
}

export function assertCanDeleteSharedList(document: SharedListDocument, uid: string): CollabActor {
	return assertOwner(document, uid);
}

function atIso(now: Date): string {
	return now.toISOString();
}

function withUpdate(
	document: SharedListDocument,
	at: string,
	patch: Partial<Pick<SharedListDocument, "name" | "ownerUid" | "memberUids" | "members" | "items" | "inviteTokenHash">>,
	event?: SharedListActivityEvent,
): SharedListDocument {
	return {
		...document,
		...patch,
		updatedAt: at,
		activity: event ? appendSharedActivity(document.activity, event) : document.activity,
	};
}

export function renameSharedList(
	document: SharedListDocument,
	uid: string,
	name: string,
	now: Date,
): SharedListDocument {
	const actor = memberActor(document, uid);
	const trimmed = name.trim();
	if (trimmed.length < MIN_LIST_NAME_LENGTH || trimmed.length > MAX_LIST_NAME_LENGTH) {
		throw new CollabAccessError("invalid_name", "Invalid list name.");
	}
	if (trimmed === document.name) return document;
	const at = atIso(now);
	return withUpdate(document, at, { name: trimmed }, {
		type: "title_renamed",
		at,
		actorUid: actor.uid,
		actorDisplayName: actor.displayName,
		oldName: document.name,
		newName: trimmed,
	});
}

function normalizedItem(input: SharedItemInput, actorUid: string, at: string): SharedListItem {
	const id = String(input.id).trim();
	if (!/^\d+$/.test(id) || (input.mediaType !== "movie" && input.mediaType !== "tv")) {
		throw new CollabAccessError("invalid_item", "Invalid title.");
	}
	const title = input.title.trim();
	if (!title) throw new CollabAccessError("invalid_item", "Invalid title.");
	const rating = typeof input.rating === "number" && Number.isFinite(input.rating) ? input.rating : null;
	return {
		id,
		mediaType: input.mediaType,
		title,
		poster: input.poster?.trim() ? input.poster : null,
		rating,
		addedAt: at,
		addedByUid: actorUid,
	};
}

export function addSharedItem(
	document: SharedListDocument,
	sharedListId: string,
	uid: string,
	input: SharedItemInput,
	now: Date,
): SharedListDocument {
	const actor = memberActor(document, uid);
	const at = atIso(now);
	const item = normalizedItem(input, actor.uid, at);
	const key = catalogKey(item.id, item.mediaType);
	if (document.items.some((existing) => catalogKey(existing.id, existing.mediaType) === key)) {
		return document;
	}
	if (document.items.length >= MAX_LIST_TITLES) throw new ListCapError(sharedListId);
	return withUpdate(document, at, { items: [item, ...document.items] }, {
		type: "item_added",
		at,
		actorUid: actor.uid,
		actorDisplayName: actor.displayName,
		itemId: item.id,
		itemTitle: item.title,
		itemMediaType: item.mediaType,
	});
}

export function removeSharedItem(
	document: SharedListDocument,
	uid: string,
	itemId: string,
	mediaType: MediaType,
	now: Date,
): SharedListDocument {
	const actor = memberActor(document, uid);
	const key = catalogKey(itemId, mediaType);
	const existing = document.items.find((item) => catalogKey(item.id, item.mediaType) === key);
	if (!existing) return document;
	const at = atIso(now);
	return withUpdate(
		document,
		at,
		{ items: document.items.filter((item) => catalogKey(item.id, item.mediaType) !== key) },
		{
			type: "item_removed",
			at,
			actorUid: actor.uid,
			actorDisplayName: actor.displayName,
			itemId: existing.id,
			itemTitle: existing.title,
			itemMediaType: existing.mediaType,
		},
	);
}

/** Hash-only storage: each call mints a new token. The raw token is returned once and cannot be read back. */
export function issueSharedInvite(
	document: SharedListDocument,
	uid: string,
	tokenHash: string,
	now: Date,
): SharedListDocument {
	const actor = assertOwner(document, uid);
	const hash = tokenHash.trim();
	if (!hash) throw new CollabAccessError("invalid_invite", "Invalid invite.");
	const at = atIso(now);
	const rotated = document.inviteTokenHash
		? {
				type: "invite_rotated" as const,
				at,
				actorUid: actor.uid,
				actorDisplayName: actor.displayName,
			}
		: undefined;
	return withUpdate(document, at, { inviteTokenHash: hash }, rotated);
}

export function acceptSharedInvite(
	document: SharedListDocument,
	actor: CollabActor,
	tokenHash: string,
	now: Date,
): { document: SharedListDocument; alreadyMember: boolean } {
	if (!document.inviteTokenHash || document.inviteTokenHash !== tokenHash.trim()) {
		throw new CollabAccessError("invalid_invite", "This invite link is no longer valid.");
	}
	const decision = sharedJoinDecision(document.memberUids, actor.uid);
	if (decision === "already-member") return { document, alreadyMember: true };
	if (decision === "full") {
		throw new CollabAccessError("member_cap", "This list already has 6 members.");
	}
	const at = atIso(now);
	const member: SharedListMember = {
		displayName: actor.displayName,
		role: "editor",
		joinedAt: at,
	};
	return {
		alreadyMember: false,
		document: withUpdate(
			document,
			at,
			{
				memberUids: [...document.memberUids, actor.uid],
				members: { ...document.members, [actor.uid]: member },
			},
			{
				type: "member_joined",
				at,
				actorUid: actor.uid,
				actorDisplayName: actor.displayName,
				targetUid: actor.uid,
				targetDisplayName: actor.displayName,
			},
		),
	};
}

function dropMember(
	document: SharedListDocument,
	uid: string,
	event: SharedListActivityEvent,
): SharedListDocument {
	const members: SharedListDocument["members"] = {};
	for (const [memberUid, member] of Object.entries(document.members)) {
		if (memberUid !== uid) members[memberUid] = member;
	}
	return withUpdate(document, event.at, {
		memberUids: document.memberUids.filter((memberUid) => memberUid !== uid),
		members,
	}, event);
}

export function kickSharedMember(
	document: SharedListDocument,
	uid: string,
	targetUid: string,
	now: Date,
): SharedListDocument {
	const actor = assertOwner(document, uid);
	if (targetUid === document.ownerUid) {
		throw new CollabAccessError("not_an_editor", "The owner cannot be removed.");
	}
	if (!document.memberUids.includes(targetUid)) {
		throw new CollabAccessError("not_found", "That person is not on this list.");
	}
	const at = atIso(now);
	const targetDisplayName = document.members[targetUid]?.displayName?.trim() || "MyMDb user";
	return dropMember(document, targetUid, {
		type: "member_removed",
		at,
		actorUid: actor.uid,
		actorDisplayName: actor.displayName,
		targetUid,
		targetDisplayName,
	});
}

export function leaveSharedList(
	document: SharedListDocument,
	uid: string,
	now: Date,
): SharedListDocument {
	const actor = memberActor(document, uid);
	if (document.ownerUid === uid) {
		throw new CollabAccessError(
			"owner_cannot_leave",
			"Owners leave by transferring ownership or deleting the list.",
		);
	}
	const at = atIso(now);
	return dropMember(document, uid, {
		type: "member_left",
		at,
		actorUid: actor.uid,
		actorDisplayName: actor.displayName,
		targetUid: actor.uid,
		targetDisplayName: actor.displayName,
	});
}

export function transferSharedOwnership(
	document: SharedListDocument,
	uid: string,
	newOwnerUid: string,
	leaveFormerOwner: boolean,
	now: Date,
): SharedListDocument {
	const actor = assertOwner(document, uid);
	const nextOwner = document.members[newOwnerUid];
	if (newOwnerUid === uid || !document.memberUids.includes(newOwnerUid) || nextOwner?.role === "owner") {
		throw new CollabAccessError("not_an_editor", "Choose an editor to transfer ownership to.");
	}
	const at = atIso(now);
	const former = document.members[uid];
	const toDisplayName = nextOwner?.displayName?.trim() || "MyMDb user";
	const members: SharedListDocument["members"] = {
		...document.members,
		[newOwnerUid]: {
			displayName: toDisplayName,
			role: "owner",
			joinedAt: nextOwner?.joinedAt ?? at,
		},
		[uid]: {
			displayName: former?.displayName ?? actor.displayName,
			role: "editor",
			joinedAt: former?.joinedAt ?? at,
		},
	};
	const transferred = withUpdate(document, at, { ownerUid: newOwnerUid, members }, {
		type: "ownership_transferred",
		at,
		actorUid: actor.uid,
		actorDisplayName: actor.displayName,
		fromUid: uid,
		toUid: newOwnerUid,
		fromDisplayName: former?.displayName ?? actor.displayName,
		toDisplayName,
	});
	if (!leaveFormerOwner) return transferred;
	return leaveSharedList(transferred, uid, now);
}
