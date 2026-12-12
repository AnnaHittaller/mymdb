import { Timestamp, type DocumentData } from "firebase-admin/firestore";
import type { H3Event } from "h3";
import type { SystemListId } from "../../types/list";
import { toUserDocument } from "../../domain/user-document/vueFireStore";
import { parseSharedList } from "../../domain/collab/parseSharedList";
import {
	buildPublishedCollaborativeListSnapshot,
	buildPublishedListSnapshot,
} from "../../domain/share/buildPublishedListSnapshot";
import { SHARED_LISTS_COLLECTION } from "../../types/collab";
import { ShareListCapError, ShareListNotFoundError } from "../../domain/share/errors";
import {
	isShareSnapshotExpired,
	parseStoredExpireAtMillis,
	publishedListExpireAtMillis,
} from "../../domain/share/publishedListExpiry";
import {
	PUBLISHED_LISTS_COLLECTION,
	type PublicPublishedListSnapshot,
	type PublishedListSnapshot,
	type PublishListResponse,
} from "../../types/share";
import { useAdminFirestore } from "./adminFirestore";

const UUID_RE =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isShareId(shareId: string): boolean {
	return UUID_RE.test(shareId);
}

function normalizeStoredSystemListId(value: string): SystemListId | undefined {
	if (value === "my-movies" || value === "favorites") {
		return "my-movies";
	}
	if (value === "watch-next") {
		return "watch-next";
	}
	return undefined;
}

function toPublicSnapshot(snapshot: PublishedListSnapshot): PublicPublishedListSnapshot {
	const { ownerUid: _ownerUid, ...rest } = snapshot;
	return rest;
}

function parseStoredSnapshot(data: DocumentData, shareId: string): PublishedListSnapshot | null {
	if (!data || typeof data !== "object") return null;
	const row = data as Record<string, unknown>;
	if (row.schemaVersion !== 1) return null;
	if (typeof row.createdAt !== "string") return null;
	if (typeof row.ownerUid !== "string") return null;
	if (typeof row.ownerDisplayName !== "string") return null;
	if (typeof row.sourceListId !== "string") return null;
	if (typeof row.sourceListName !== "string") return null;
	if (row.sourceListKind !== "custom" && row.sourceListKind !== "system") return null;
	if (!Array.isArray(row.items)) return null;
	return {
		schemaVersion: 1,
		shareId,
		createdAt: row.createdAt,
		ownerUid: row.ownerUid,
		ownerDisplayName: row.ownerDisplayName,
		sourceListId: row.sourceListId,
		sourceListName: row.sourceListName,
		sourceListKind: row.sourceListKind,
		...(typeof row.sourceSystemListId === "string"
			? (() => {
					const sourceSystemListId = normalizeStoredSystemListId(row.sourceSystemListId);
					return sourceSystemListId ? { sourceSystemListId } : {};
				})()
			: {}),
		items: row.items as PublishedListSnapshot["items"],
	};
}

export async function loadOwnerUserDocument(uid: string, event?: H3Event) {
	const db = useAdminFirestore(event);
	const snapshot = await db.collection("users").doc(uid).get();
	if (!snapshot.exists) {
		return null;
	}
	return toUserDocument(snapshot.data(), uid);
}

async function readSharedListForPublish(sharedListId: string, event?: H3Event) {
	const db = useAdminFirestore(event);
	const snap = await db.collection(SHARED_LISTS_COLLECTION).doc(sharedListId).get();
	if (!snap.exists) return null;
	return parseSharedList(snap.data());
}

export async function publishListSnapshot(
	uid: string,
	listId: string,
	origin: string,
	event?: H3Event,
): Promise<PublishListResponse> {
	const document = await loadOwnerUserDocument(uid, event);
	if (!document) {
		throw createError({ statusCode: 404, message: "User library not found." });
	}
	const list = document.lists.find((row) => row.id === listId);
	const shareId = crypto.randomUUID();
	const createdAt = new Date().toISOString();
	let snapshot: PublishedListSnapshot;
	try {
		if (list?.kind === "shared") {
			const shared = await readSharedListForPublish(list.sharedListId, event);
			if (!shared || !shared.memberUids.includes(uid)) {
				throw new ShareListNotFoundError();
			}
			if (shared.ownerUid !== uid) {
				throw createError({ statusCode: 403, message: "Only the list owner can publish a share link." });
			}
			snapshot = buildPublishedCollaborativeListSnapshot(
				document,
				listId,
				shared,
				shareId,
				createdAt,
			);
		} else {
			snapshot = buildPublishedListSnapshot(document, listId, shareId, createdAt);
		}
	} catch (error) {
		if (error instanceof ShareListNotFoundError) {
			throw createError({ statusCode: 404, message: error.message });
		}
		if (error instanceof ShareListCapError) {
			throw createError({ statusCode: 400, message: error.message });
		}
		throw error;
	}
	const db = useAdminFirestore(event);
	const expireAt = Timestamp.fromMillis(publishedListExpireAtMillis());
	await db.collection(PUBLISHED_LISTS_COLLECTION).doc(shareId).create({ ...snapshot, expireAt });
	const url = `${origin.replace(/\/$/, "")}/s/${shareId}`;
	return { shareId, url };
}

export async function readPublicListSnapshot(
	shareId: string,
	event?: H3Event,
): Promise<PublicPublishedListSnapshot | null> {
	const db = useAdminFirestore(event);
	const snapshot = await db.collection(PUBLISHED_LISTS_COLLECTION).doc(shareId).get();
	if (!snapshot.exists) {
		return null;
	}
	const raw = snapshot.data() ?? {};
	const expireAtMs = parseStoredExpireAtMillis((raw as Record<string, unknown>).expireAt);
	if (expireAtMs === null) {
		return null;
	}
	if (isShareSnapshotExpired(expireAtMs)) {
		void snapshot.ref.delete().catch(() => {});
		return null;
	}
	const parsed = parseStoredSnapshot(raw, shareId);
	if (!parsed) {
		return null;
	}
	return toPublicSnapshot(parsed);
}