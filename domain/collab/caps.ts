import {
	MAX_SHARED_LIST_MEMBERS,
	SHARED_LIST_ACTIVITY_STORE_LIMIT,
	SHARED_LIST_ACTIVITY_UI_LIMIT,
	type SharedListActivityEvent,
} from "../../types/collab";

export type SharedJoinDecision = "already-member" | "ok" | "full";

/** Accept is idempotent for someone who is already on the list. */
export function sharedJoinDecision(memberUids: readonly string[], uid: string): SharedJoinDecision {
	if (memberUids.includes(uid)) return "already-member";
	if (memberUids.length >= MAX_SHARED_LIST_MEMBERS) return "full";
	return "ok";
}

/** Chronological log, oldest first, capped for storage. */
export function appendSharedActivity(
	activity: readonly SharedListActivityEvent[],
	event: SharedListActivityEvent,
): SharedListActivityEvent[] {
	const start = Math.max(0, activity.length + 1 - SHARED_LIST_ACTIVITY_STORE_LIMIT);
	return activity.slice(start).concat(event);
}

/** Newest first, limited to what the list page shows. Invite rotations stay in storage only. */
export function sharedActivityForUi(
	activity: readonly SharedListActivityEvent[],
): SharedListActivityEvent[] {
	const stored = activity.filter((event) => event.type !== "invite_rotated");
	const start = Math.max(0, stored.length - SHARED_LIST_ACTIVITY_UI_LIMIT);
	return stored.slice(start).reverse();
}
