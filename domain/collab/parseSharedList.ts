import {
	SHARED_LIST_SCHEMA_VERSION,
	type SharedListActivityEvent,
	type SharedListDocument,
	type SharedListItem,
	type SharedListMember,
	type SharedListRole,
} from "../../types/collab";
import type { MediaType } from "../../types/catalog";

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseMember(value: unknown): SharedListMember | null {
	if (!isRecord(value)) return null;
	if (value.role !== "owner" && value.role !== "editor") return null;
	if (typeof value.displayName !== "string" || typeof value.joinedAt !== "string") return null;
	return {
		displayName: value.displayName,
		role: value.role as SharedListRole,
		joinedAt: value.joinedAt,
	};
}

function parseItem(value: unknown): SharedListItem | null {
	if (!isRecord(value)) return null;
	if (typeof value.id !== "string" || !/^\d+$/.test(value.id)) return null;
	if (value.mediaType !== "movie" && value.mediaType !== "tv") return null;
	if (typeof value.title !== "string" || typeof value.addedAt !== "string" || typeof value.addedByUid !== "string") {
		return null;
	}
	const rating = value.rating === null || typeof value.rating === "number" ? value.rating : null;
	const poster = typeof value.poster === "string" ? value.poster : null;
	return {
		id: value.id,
		mediaType: value.mediaType as MediaType,
		title: value.title,
		poster,
		rating,
		addedAt: value.addedAt,
		addedByUid: value.addedByUid,
	};
}

function parseActivity(value: unknown): SharedListActivityEvent | null {
	if (!isRecord(value) || typeof value.type !== "string") return null;
	if (typeof value.at !== "string" || typeof value.actorUid !== "string" || typeof value.actorDisplayName !== "string") {
		return null;
	}
	const base = { at: value.at, actorUid: value.actorUid, actorDisplayName: value.actorDisplayName };
	if (value.type === "item_added" || value.type === "item_removed") {
		if (typeof value.itemId !== "string" || typeof value.itemTitle !== "string") return null;
		const itemMediaType = value.itemMediaType === "tv" ? "tv" : value.itemMediaType === "movie" ? "movie" : undefined;
		return {
			...base,
			type: value.type,
			itemId: value.itemId,
			itemTitle: value.itemTitle,
			...(itemMediaType ? { itemMediaType } : {}),
		};
	}
	if (value.type === "title_renamed") {
		if (typeof value.oldName !== "string" || typeof value.newName !== "string") return null;
		return { ...base, type: value.type, oldName: value.oldName, newName: value.newName };
	}
	if (value.type === "member_joined" || value.type === "member_left" || value.type === "member_removed") {
		if (typeof value.targetUid !== "string" || typeof value.targetDisplayName !== "string") return null;
		return { ...base, type: value.type, targetUid: value.targetUid, targetDisplayName: value.targetDisplayName };
	}
	if (value.type === "ownership_transferred") {
		if (
			typeof value.fromUid !== "string"
			|| typeof value.toUid !== "string"
			|| typeof value.fromDisplayName !== "string"
			|| typeof value.toDisplayName !== "string"
		) {
			return null;
		}
		return {
			...base,
			type: value.type,
			fromUid: value.fromUid,
			toUid: value.toUid,
			fromDisplayName: value.fromDisplayName,
			toDisplayName: value.toDisplayName,
		};
	}
	if (value.type === "invite_rotated" || value.type === "list_deleted") {
		return { ...base, type: value.type };
	}
	return null;
}

export function parseSharedList(data: unknown): SharedListDocument | null {
	if (!isRecord(data)) return null;
	if (data.schemaVersion !== SHARED_LIST_SCHEMA_VERSION) return null;
	if (typeof data.name !== "string" || typeof data.ownerUid !== "string") return null;
	if (typeof data.createdAt !== "string" || typeof data.updatedAt !== "string") return null;
	if (!Array.isArray(data.memberUids)) return null;
	const memberUids = data.memberUids.filter((uid): uid is string => typeof uid === "string" && uid.length > 0);
	if (!memberUids.includes(data.ownerUid)) return null;
	const members: SharedListDocument["members"] = {};
	if (isRecord(data.members)) {
		for (const [uid, member] of Object.entries(data.members)) {
			const parsed = parseMember(member);
			if (parsed) members[uid] = parsed;
		}
	}
	const items = Array.isArray(data.items) ? data.items.flatMap((item) => {
		const parsed = parseItem(item);
		return parsed ? [parsed] : [];
	}) : [];
	const activity = Array.isArray(data.activity) ? data.activity.flatMap((event) => {
		const parsed = parseActivity(event);
		return parsed ? [parsed] : [];
	}) : [];
	const inviteTokenHash = typeof data.inviteTokenHash === "string" && data.inviteTokenHash
		? data.inviteTokenHash
		: null;
	return {
		schemaVersion: SHARED_LIST_SCHEMA_VERSION,
		name: data.name,
		ownerUid: data.ownerUid,
		memberUids,
		members,
		items,
		inviteTokenHash,
		activity,
		createdAt: data.createdAt,
		updatedAt: data.updatedAt,
	};
}
