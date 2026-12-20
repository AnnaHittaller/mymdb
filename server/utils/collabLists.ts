import type { H3Event } from "h3";
import { convertCustomListToShared } from "../../domain/collab/convertCustomList";
import { cloneList } from "../../domain/collab/cloneList";
import {
	acceptSharedInvite,
	addSharedItem,
	assertCanDeleteSharedList,
	issueSharedInvite,
	kickSharedMember,
	leaveSharedList,
	memberActor,
	removeSharedItem,
	renameSharedList,
	transferSharedOwnership,
	type SharedItemInput,
} from "../../domain/collab/mutateSharedList";
import { parseSharedList } from "../../domain/collab/parseSharedList";
import {
	collabDisplayName,
	ensureSharedPointer,
	renameSharedPointer,
	toCollaborativeListView,
	upsertActorLibraryTitle,
	withoutSharedPointer,
} from "../../domain/collab/pointers";
import {
	LIBRARY_REWRITE_REFUSED,
	savedMoviesWereDropped,
	savedSeenKeysWereDropped,
} from "../../domain/user-document/libraryWriteGuard";
import type { UserDocumentData } from "../../domain/user-document/types";
import { serializeUserDocument, toUserDocument } from "../../domain/user-document/vueFireStore";
import { SHARED_LISTS_COLLECTION, type CollaborativeListView, type SharedListDocument } from "../../types/collab";
import type { MediaType } from "../../types/catalog";
import { catalogKey } from "../../utils/catalogKey";
import { isCollaborativeListId, syncListOrder } from "../../domain/user-document/listHelpers";
import { collabPushIntent, collabPushSkipReason } from "../../domain/collab/pushIntent";
import { useAdminFirestore } from "./adminFirestore";
import { notifyCollabPush } from "./collabPush";
import { rethrowCollabError } from "./collabHttp";
import { createInviteToken, hashInviteToken, inviteAcceptPath } from "./inviteToken";
import { publicAppOrigin } from "./publicAppOrigin";

type SharedWrite = SharedListDocument | "delete" | "unchanged";

type LoadedUser = {
	exists: boolean;
	unreadable: boolean;
	document: UserDocumentData | null;
};

function requireSharedListId(sharedListId: string): string {
	const id = sharedListId.trim();
	if (!isCollaborativeListId(id)) {
		throw createError({ statusCode: 400, message: "Invalid list." });
	}
	return id;
}

function loadUser(uid: string, exists: boolean, data: unknown): LoadedUser {
	if (!exists) return { exists: false, unreadable: false, document: null };
	const document = toUserDocument(data, uid);
	const unreadable = !document
		|| savedMoviesWereDropped(data, document.movies.length)
		|| savedSeenKeysWereDropped(data, document.seenKeys?.length ?? 0);
	if (unreadable || !document) return { exists: true, unreadable: true, document: null };
	return { exists: true, unreadable: false, document };
}

function requireLoadedUser(loaded: LoadedUser): UserDocumentData {
	if (!loaded.exists || !loaded.document) {
		if (loaded.unreadable) {
			throw createError({ statusCode: 409, message: LIBRARY_REWRITE_REFUSED });
		}
		throw createError({ statusCode: 404, message: "User library not found." });
	}
	return loaded.document;
}

function changedUser(
	user: UserDocumentData,
	lists: UserDocumentData["lists"],
	movies: UserDocumentData["movies"] = user.movies,
): UserDocumentData[] {
	if (lists === user.lists && movies === user.movies) return [];
	const addedIds = lists
		.filter((list) => !user.lists.some((entry) => entry.id === list.id))
		.map((list) => list.id);
	let listOrder = user.listOrder;
	if (listOrder?.length && lists !== user.lists) {
		const withoutRemoved = listOrder.filter((id) => lists.some((list) => list.id === id));
		listOrder = syncListOrder(lists, [...withoutRemoved, ...addedIds]);
	}
	return [
		{
			...user,
			lists,
			movies,
			...(listOrder?.length ? { listOrder } : {}),
		},
	];
}

async function guard<T>(run: () => Promise<T>): Promise<T> {
	try {
		return await run();
	} catch (error) {
		rethrowCollabError(error);
	}
}

async function editSharedList<T>(
	event: H3Event,
	sharedListId: string,
	edit: (ctx: {
		sharedList: SharedListDocument;
		readUser: (uid: string) => Promise<UserDocumentData | null>;
		readActor: (uid: string) => Promise<UserDocumentData>;
	}) => Promise<{ sharedList: SharedWrite; users: UserDocumentData[]; value: T; actorUid: string }>,
): Promise<T> {
	const db = useAdminFirestore(event);
	const sharedRef = db.collection(SHARED_LISTS_COLLECTION).doc(sharedListId);
	const outcome = await db.runTransaction(async (transaction) => {
		const sharedSnap = await transaction.get(sharedRef);
		const sharedList = sharedSnap.exists ? parseSharedList(sharedSnap.data()) : null;
		if (!sharedList) {
			throw createError({ statusCode: 404, message: "List not found." });
		}
		const cache = new Map<string, LoadedUser>();
		async function load(uid: string): Promise<LoadedUser> {
			const cached = cache.get(uid);
			if (cached) return cached;
			const snap = await transaction.get(db.collection("users").doc(uid));
			const loaded = loadUser(uid, snap.exists, snap.data());
			cache.set(uid, loaded);
			return loaded;
		}
		const result = await edit({
			sharedList,
			readUser: async (uid) => (await load(uid)).document,
			readActor: async (uid) => requireLoadedUser(await load(uid)),
		});
		if (result.sharedList === "delete") transaction.delete(sharedRef);
		else if (result.sharedList !== "unchanged") transaction.set(sharedRef, result.sharedList);
		for (const user of result.users) {
			transaction.set(db.collection("users").doc(user.uid), serializeUserDocument(user), { merge: true });
		}
		return {
			value: result.value,
			before: sharedList,
			write: result.sharedList,
			actorUid: result.actorUid,
		};
	});
	const intentInput = {
		sharedListId,
		actorUid: outcome.actorUid,
		before: outcome.before,
		write: outcome.write,
	};
	const intent = collabPushIntent(intentInput);
	const writeKind = outcome.write === "delete" || outcome.write === "unchanged"
		? outcome.write
		: "update";
	console.info("collab write", {
		sharedListId,
		write: writeKind,
		eventType: intent?.eventType ?? null,
		recipients: intent?.recipients.length ?? 0,
		skip: intent ? null : collabPushSkipReason(intentInput),
		members: outcome.write === "delete" || outcome.write === "unchanged"
			? outcome.before.memberUids.length
			: outcome.write.memberUids.length,
		activityBefore: outcome.before.activity.length,
		activityAfter: outcome.write === "delete" || outcome.write === "unchanged"
			? outcome.before.activity.length
			: outcome.write.activity.length,
	});
	await notifyCollabPush(event, intent);
	return outcome.value;
}

export async function createCollaborativeList(
	event: H3Event,
	uid: string,
	listId: string,
): Promise<CollaborativeListView> {
	return guard(async () => {
		const db = useAdminFirestore(event);
		const sharedListId = crypto.randomUUID();
		const now = new Date();
		const created = await db.runTransaction(async (transaction) => {
			const userRef = db.collection("users").doc(uid);
			const snap = await transaction.get(userRef);
			const actor = requireLoadedUser(loadUser(uid, snap.exists, snap.data()));
			const converted = convertCustomListToShared({
				lists: actor.lists,
				movies: actor.movies,
				listId,
				ownerUid: uid,
				ownerDisplayName: collabDisplayName(actor.username),
				sharedListId,
				now,
			});
			transaction.set(db.collection(SHARED_LISTS_COLLECTION).doc(sharedListId), converted.sharedList);
			transaction.set(userRef, serializeUserDocument({
				...actor,
				lists: converted.lists,
				movies: converted.movies,
			}), { merge: true });
			return converted.sharedList;
		});
		console.info("collab write", {
			sharedListId,
			write: "create",
			eventType: null,
			recipients: 0,
			skip: "no_recipients",
			members: created.memberUids.length,
			activityBefore: 0,
			activityAfter: created.activity.length,
		});
		return toCollaborativeListView(sharedListId, created);
	});
}

export async function renameCollaborativeList(
	event: H3Event,
	uid: string,
	sharedListId: string,
	name: string,
): Promise<CollaborativeListView> {
	const id = requireSharedListId(sharedListId);
	return guard(() => editSharedList(event, id, async ({ sharedList, readUser }) => {
		const next = renameSharedList(sharedList, uid, name, new Date());
		const users: UserDocumentData[] = [];
		if (next !== sharedList) {
			for (const memberUid of next.memberUids) {
				const user = await readUser(memberUid);
				if (!user) continue;
				users.push(...changedUser(user, renameSharedPointer(user.lists, id, next.name)));
			}
		}
		return {
			sharedList: next === sharedList ? "unchanged" : next,
			users,
			value: toCollaborativeListView(id, next),
			actorUid: uid,
		};
	}));
}

export async function deleteCollaborativeList(
	event: H3Event,
	uid: string,
	sharedListId: string,
): Promise<{ deleted: true }> {
	const id = requireSharedListId(sharedListId);
	return guard(() => editSharedList(event, id, async ({ sharedList, readUser }) => {
		assertCanDeleteSharedList(sharedList, uid);
		const users: UserDocumentData[] = [];
		for (const memberUid of sharedList.memberUids) {
			const user = await readUser(memberUid);
			if (!user) continue;
			users.push(...changedUser(user, withoutSharedPointer(user.lists, id)));
		}
		return { sharedList: "delete", users, value: { deleted: true }, actorUid: uid };
	}));
}

export async function addCollaborativeItem(
	event: H3Event,
	uid: string,
	sharedListId: string,
	input: SharedItemInput,
): Promise<CollaborativeListView> {
	const id = requireSharedListId(sharedListId);
	return guard(() => editSharedList(event, id, async ({ sharedList, readActor }) => {
		const next = addSharedItem(sharedList, id, uid, input, new Date());
		const actor = next === sharedList ? null : await readActor(uid);
		const added = next.items.find((item) => catalogKey(item.id, item.mediaType) === catalogKey(input.id, input.mediaType));
		const movies = actor ? upsertActorLibraryTitle(actor.movies, added ?? input) : [];
		return {
			sharedList: next === sharedList ? "unchanged" : next,
			users: actor ? changedUser(actor, actor.lists, movies) : [],
			value: toCollaborativeListView(id, next),
			actorUid: uid,
		};
	}));
}

export async function removeCollaborativeItem(
	event: H3Event,
	uid: string,
	sharedListId: string,
	itemId: string,
	mediaType: MediaType,
): Promise<CollaborativeListView> {
	const id = requireSharedListId(sharedListId);
	return guard(() => editSharedList(event, id, async ({ sharedList }) => {
		const next = removeSharedItem(sharedList, uid, itemId, mediaType, new Date());
		return {
			sharedList: next === sharedList ? "unchanged" : next,
			users: [],
			value: toCollaborativeListView(id, next),
			actorUid: uid,
		};
	}));
}

export async function issueCollaborativeInvite(
	event: H3Event,
	uid: string,
	sharedListId: string,
): Promise<{ url: string; sharedListId: string }> {
	const id = requireSharedListId(sharedListId);
	const issued = createInviteToken();
	const origin = publicAppOrigin(event);
	return guard(async () => {
		await editSharedList(event, id, async ({ sharedList }) => {
			const next = issueSharedInvite(sharedList, uid, issued.tokenHash, new Date());
			return { sharedList: next, users: [], value: undefined, actorUid: uid };
		});
		return { url: `${origin}${inviteAcceptPath(issued.token)}`, sharedListId: id };
	});
}

export async function acceptCollaborativeInvite(
	event: H3Event,
	uid: string,
	token: string,
): Promise<{ sharedListId: string; alreadyMember: boolean }> {
	const trimmed = token.trim();
	if (!trimmed || trimmed.length > 200) {
		throw createError({ statusCode: 400, message: "This invite link is no longer valid.", data: { code: "invalid_invite" } });
	}
	return guard(async () => {
		const db = useAdminFirestore(event);
		const tokenHash = hashInviteToken(trimmed);
		const found = await db.collection(SHARED_LISTS_COLLECTION).where("inviteTokenHash", "==", tokenHash).limit(1).get();
		const sharedListId = found.docs[0]?.id;
		if (!sharedListId) {
			throw createError({ statusCode: 400, message: "This invite link is no longer valid.", data: { code: "invalid_invite" } });
		}
		return editSharedList(event, sharedListId, async ({ sharedList, readActor }) => {
			const actorDoc = await readActor(uid);
			const accepted = acceptSharedInvite(sharedList, {
				uid,
				displayName: collabDisplayName(actorDoc.username),
			}, tokenHash, new Date());
			const lists = ensureSharedPointer(actorDoc.lists, {
				sharedListId,
				name: accepted.document.name,
				localId: crypto.randomUUID(),
				createdAt: new Date(),
			});
			return {
				sharedList: accepted.document === sharedList ? "unchanged" : accepted.document,
				users: changedUser(actorDoc, lists),
				value: { sharedListId, alreadyMember: accepted.alreadyMember },
				actorUid: uid,
			};
		});
	});
}

export async function kickCollaborativeMember(
	event: H3Event,
	uid: string,
	sharedListId: string,
	targetUid: string,
): Promise<CollaborativeListView> {
	const id = requireSharedListId(sharedListId);
	const target = targetUid.trim();
	if (!target) throw createError({ statusCode: 400, message: "Missing member." });
	return guard(() => editSharedList(event, id, async ({ sharedList, readUser }) => {
		const next = kickSharedMember(sharedList, uid, target, new Date());
		const user = await readUser(target);
		return {
			sharedList: next,
			users: user ? changedUser(user, withoutSharedPointer(user.lists, id)) : [],
			value: toCollaborativeListView(id, next),
			actorUid: uid,
		};
	}));
}

export async function leaveCollaborativeList(
	event: H3Event,
	uid: string,
	sharedListId: string,
): Promise<{ left: true }> {
	const id = requireSharedListId(sharedListId);
	return guard(() => editSharedList(event, id, async ({ sharedList, readActor }) => {
		const next = leaveSharedList(sharedList, uid, new Date());
		const actor = await readActor(uid);
		return {
			sharedList: next,
			users: changedUser(actor, withoutSharedPointer(actor.lists, id)),
			value: { left: true as const },
			actorUid: uid,
		};
	}));
}

export async function transferCollaborativeOwnership(
	event: H3Event,
	uid: string,
	sharedListId: string,
	newOwnerUid: string,
	leaveFormerOwner: boolean,
): Promise<CollaborativeListView> {
	const id = requireSharedListId(sharedListId);
	const nextOwner = newOwnerUid.trim();
	if (!nextOwner) {
		throw createError({ statusCode: 400, message: "Choose an editor to transfer ownership to.", data: { code: "not_an_editor" } });
	}
	return guard(() => editSharedList(event, id, async ({ sharedList, readUser }) => {
		const next = transferSharedOwnership(sharedList, uid, nextOwner, leaveFormerOwner, new Date());
		const former = leaveFormerOwner ? await readUser(uid) : null;
		return {
			sharedList: next,
			users: former ? changedUser(former, withoutSharedPointer(former.lists, id)) : [],
			value: toCollaborativeListView(id, next),
			actorUid: uid,
		};
	}));
}

export async function cloneCollaborativeList(
	event: H3Event,
	uid: string,
	sharedListId: string,
	name: string | undefined,
): Promise<{ listId: string; name: string; skippedCap: number }> {
	const id = requireSharedListId(sharedListId);
	return guard(() => editSharedList(event, id, async ({ sharedList, readActor }) => {
		memberActor(sharedList, uid);
		const actor = await readActor(uid);
		const listId = crypto.randomUUID();
		const now = new Date();
		const cloned = cloneList({
			lists: actor.lists,
			movies: actor.movies,
			items: sharedList.items,
			name: name?.trim() || sharedList.name,
			listId,
			now,
		});
		const created = cloned.lists.find((list) => list.id === listId);
		return {
			sharedList: "unchanged",
			users: changedUser(actor, cloned.lists, cloned.movies),
			value: { listId, name: created?.name ?? cloned.listId, skippedCap: cloned.skippedCap },
			actorUid: uid,
		};
	}));
}
