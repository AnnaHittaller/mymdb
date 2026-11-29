import type { PublishedListItem } from "../../types/share";
import type { SharedUserList, UserList } from "../../types/list";

export type CollaborativeImportPlan = {
	sharedListId: string;
	/**
	 * Titles to fork into a new private list.
	 * `null` when the file only references the live list (editor export).
	 */
	cloneItems: PublishedListItem[] | null;
	pointer: "restore" | "lost";
};

/**
 * Collaborative lists the viewer does not own. Export should warn that those
 * rows are references and omit their titles. Unknown ownership counts as not owned.
 */
export function editorCollaborativeListsInSelection(
	lists: readonly UserList[],
	selectedListIds: readonly string[],
	ownerUidBySharedListId: ReadonlyMap<string, string>,
	viewerUid: string,
): SharedUserList[] {
	const selected = new Set(selectedListIds);
	const editors: SharedUserList[] = [];
	for (const list of lists) {
		if (list.kind !== "shared" || !selected.has(list.id)) continue;
		if (ownerUidBySharedListId.get(list.sharedListId) === viewerUid) continue;
		editors.push(list);
	}
	return editors;
}

/**
 * Import never writes the live shared document.
 * A payload that includes items becomes a private clone. A reference row does not.
 * The pointer is restored only while the viewer is still a member.
 */
export function planCollaborativeImport(input: {
	sharedListId: string;
	items: readonly PublishedListItem[] | null;
	viewerUid: string;
	memberUids: readonly string[] | null;
}): CollaborativeImportPlan {
	const member = input.memberUids?.includes(input.viewerUid) ?? false;
	return {
		sharedListId: input.sharedListId,
		cloneItems: input.items ? input.items.slice() : null,
		pointer: member ? "restore" : "lost",
	};
}
