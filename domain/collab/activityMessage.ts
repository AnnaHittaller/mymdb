import type { SharedListActivityEvent } from "../../types/collab";

export type ActivityTranslate = (key: string, params?: Record<string, string>) => string;

export type CollabActivityMessageOptions = {
	itemTitle?: string;
};

export function collabActivityMessage(
	event: SharedListActivityEvent,
	t: ActivityTranslate,
	options?: CollabActivityMessageOptions,
): string {
	switch (event.type) {
		case "item_added":
			return t("lists.collab.activityItemAdded", {
				name: event.actorDisplayName,
				title: options?.itemTitle ?? event.itemTitle,
			});
		case "item_removed":
			return t("lists.collab.activityItemRemoved", {
				name: event.actorDisplayName,
				title: options?.itemTitle ?? event.itemTitle,
			});
		case "title_renamed":
			return t("lists.collab.activityRenamed", {
				name: event.actorDisplayName,
				title: event.newName,
			});
		case "member_joined":
			return t("lists.collab.activityMemberJoined", { name: event.targetDisplayName });
		case "member_left":
			return t("lists.collab.activityMemberLeft", { name: event.targetDisplayName });
		case "member_removed":
			return t("lists.collab.activityMemberRemoved", {
				actor: event.actorDisplayName,
				name: event.targetDisplayName,
			});
		case "ownership_transferred":
			return t("lists.collab.activityOwnershipTransferred", {
				from: event.fromDisplayName,
				to: event.toDisplayName,
			});
		case "invite_rotated":
			return t("lists.collab.activityInviteRotated", { name: event.actorDisplayName });
		case "list_deleted":
			return t("lists.collab.activityListDeleted", { name: event.actorDisplayName });
	}
}