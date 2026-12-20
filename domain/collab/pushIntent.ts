import type { ActivityTranslate } from "./activityMessage";
import { collabActivityMessage } from "./activityMessage";
import { activityItemTitle } from "./activityItemTitles";
import type { SharedListActivityEvent, SharedListDocument, SharedListItem } from "../../types/collab";

export const COLLAB_PUSH_LISTS_PATH = "/lists";

export type CollabPushWrite = SharedListDocument | "delete" | "unchanged";

export type CollabPushIntent = {
	sharedListId: string;
	listName: string;
	actorUid: string;
	at: string;
	eventType: string;
	recipients: string[];
	/** Kicked account: second-person body and the lists home path. */
	removedUids: string[];
	/** Delete: every recipient opens the lists home. */
	openHome: boolean;
	activityEvent?: SharedListActivityEvent;
	/** Items still needed to resolve movie vs TV when an older event has no media type. */
	listItems?: Pick<SharedListItem, "id" | "mediaType">[];
	transferLeave?: { from: string; to: string; name: string };
};

function titleLookupItems(
	before: readonly SharedListItem[],
	after: readonly SharedListItem[],
): Pick<SharedListItem, "id" | "mediaType">[] {
	const seen = new Set<string>();
	const items: Pick<SharedListItem, "id" | "mediaType">[] = [];
	for (const item of [...after, ...before]) {
		const key = `${item.mediaType}:${item.id}`;
		if (seen.has(key)) continue;
		seen.add(key);
		items.push({ id: item.id, mediaType: item.mediaType });
	}
	return items;
}

/** Events appended by one or more `appendSharedActivity` calls, including when the store cap drops the head. */
export function activityEventsAppended(
	before: readonly SharedListActivityEvent[],
	after: readonly SharedListActivityEvent[],
): SharedListActivityEvent[] {
	const max = Math.min(after.length, before.length + 5);
	for (let count = 0; count <= max; count++) {
		const kept = after.slice(0, after.length - count);
		const dropped = before.length - kept.length;
		if (dropped < 0) continue;
		const prefix = before.slice(dropped);
		if (prefix.length === kept.length && prefix.every((event, index) => event === kept[index])) {
			return after.slice(after.length - count);
		}
	}
	return [];
}

export function collabPushTitle(listName: string): string {
	return `«${listName}»`;
}

export function collabPushPath(intent: CollabPushIntent, uid: string): string {
	if (intent.openHome || intent.removedUids.includes(uid)) return COLLAB_PUSH_LISTS_PATH;
	return `/lists/c/${intent.sharedListId}`;
}

export function collabPushBody(
	intent: CollabPushIntent,
	uid: string,
	t: ActivityTranslate,
	localizedTitles?: Readonly<Record<string, string>>,
): string {
	if (intent.removedUids.includes(uid) && intent.activityEvent?.type === "member_removed") {
		return t("lists.collab.activityMemberRemovedYou", { actor: intent.activityEvent.actorDisplayName });
	}
	if (intent.transferLeave) {
		return t("lists.collab.activityTransferAndLeave", intent.transferLeave);
	}
	if (!intent.activityEvent) return "";
	const event = intent.activityEvent;
	if (event.type !== "item_added" && event.type !== "item_removed") {
		return collabActivityMessage(event, t);
	}
	return collabActivityMessage(event, t, {
		itemTitle: activityItemTitle(event, intent.listItems ?? [], localizedTitles ?? {}),
	});
}

export type CollabPushSkipReason = "unchanged" | "no_new_activity" | "no_recipients";

/** Why a write produces no push. Null when `collabPushIntent` would send. */
export function collabPushSkipReason(input: {
	actorUid: string;
	before: SharedListDocument;
	write: CollabPushWrite;
}): CollabPushSkipReason | null {
	if (input.write === "unchanged") return "unchanged";
	if (input.write === "delete") {
		return input.before.memberUids.some((uid) => uid !== input.actorUid) ? null : "no_recipients";
	}
	const appended = activityEventsAppended(input.before.activity, input.write.activity)
		.filter((event) => event.type !== "invite_rotated");
	if (appended.length === 0) return "no_new_activity";
	const event = appended[appended.length - 1];
	const recipients = new Set(input.write.memberUids.filter((uid) => uid !== input.actorUid));
	if (event?.type === "member_removed" && event.targetUid !== input.actorUid) {
		recipients.add(event.targetUid);
	}
	return recipients.size === 0 ? "no_recipients" : null;
}

export function collabPushIntent(input: {
	sharedListId: string;
	actorUid: string;
	before: SharedListDocument;
	write: CollabPushWrite;
	now?: Date;
}): CollabPushIntent | null {
	if (input.write === "unchanged") return null;
	const now = input.now ?? new Date();
	if (input.write === "delete") {
		const recipients = input.before.memberUids.filter((uid) => uid !== input.actorUid);
		if (recipients.length === 0) return null;
		const at = now.toISOString();
		return {
			sharedListId: input.sharedListId,
			listName: input.before.name,
			actorUid: input.actorUid,
			at,
			eventType: "list_deleted",
			recipients,
			removedUids: [],
			openHome: true,
			activityEvent: {
				type: "list_deleted",
				at,
				actorUid: input.actorUid,
				actorDisplayName: input.before.members[input.actorUid]?.displayName?.trim() || "MyMDb user",
			},
		};
	}

	const appended = activityEventsAppended(input.before.activity, input.write.activity)
		.filter((event) => event.type !== "invite_rotated");
	if (appended.length === 0) return null;

	const transfer = appended.find((event) => event.type === "ownership_transferred");
	const left = appended.find((event) => event.type === "member_left");
	const recipients = input.write.memberUids.filter((uid) => uid !== input.actorUid);
	if (transfer?.type === "ownership_transferred" && left?.type === "member_left" && appended.length === 2) {
		if (recipients.length === 0) return null;
		return {
			sharedListId: input.sharedListId,
			listName: input.write.name,
			actorUid: input.actorUid,
			at: left.at,
			eventType: "transfer_and_leave",
			recipients,
			removedUids: [],
			openHome: false,
			transferLeave: {
				from: transfer.fromDisplayName,
				to: transfer.toDisplayName,
				name: left.targetDisplayName,
			},
		};
	}

	const event = appended[appended.length - 1];
	if (!event) return null;
	const removedUids = event.type === "member_removed" ? [event.targetUid] : [];
	const recipientSet = new Set(recipients);
	for (const uid of removedUids) {
		if (uid !== input.actorUid) recipientSet.add(uid);
	}
	const nextRecipients = [...recipientSet];
	if (nextRecipients.length === 0) return null;
	return {
		sharedListId: input.sharedListId,
		listName: input.write.name,
		actorUid: input.actorUid,
		at: event.at,
		eventType: event.type,
		recipients: nextRecipients,
		removedUids,
		openHome: false,
		activityEvent: event,
		...(event.type === "item_added" || event.type === "item_removed"
			? { listItems: titleLookupItems(input.before.items, input.write.items) }
			: {}),
	};
}
