import { getDoc, doc } from "firebase/firestore";
import type { useFirestore } from "vuefire";
import { parseSharedList } from "~/domain/collab/parseSharedList";
import type { SharedListItem } from "~/types/collab";
import { SHARED_LISTS_COLLECTION } from "~/types/collab";
import type { UserList } from "~/types/list";
import { isCollaborativeListId } from "~/domain/user-document/listHelpers";

export type CollabSnapshot = {
	ownerUid: string;
	memberUids: string[];
	items: SharedListItem[];
};

export async function fetchCollabSnapshotsForLists(
	db: ReturnType<typeof useFirestore>,
	lists: readonly UserList[],
): Promise<Map<string, CollabSnapshot>> {
	const next = new Map<string, CollabSnapshot>();
	for (const list of lists) {
		if (list.kind !== "shared") continue;
		const sharedListId = list.sharedListId.trim();
		if (!isCollaborativeListId(sharedListId)) continue;
		try {
			const snap = await getDoc(doc(db, SHARED_LISTS_COLLECTION, sharedListId));
			const parsed = parseSharedList(snap.data());
			if (!parsed) continue;
			next.set(sharedListId, {
				ownerUid: parsed.ownerUid,
				memberUids: parsed.memberUids,
				items: parsed.items,
			});
		} catch {
			/* ignore unreachable shared lists */
		}
	}
	return next;
}