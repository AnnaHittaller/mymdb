import { doc, type DocumentReference } from "firebase/firestore";
import type { MaybeRefOrGetter } from "vue";
import { useCurrentUser, useDocument, useFirestore } from "vuefire";
import { parseSharedList } from "../domain/collab/parseSharedList";
import { toCollaborativeListView } from "../domain/collab/pointers";
import { isCollaborativeListId } from "../domain/user-document/listHelpers";
import { SHARED_LISTS_COLLECTION, type CollaborativeListView } from "../types/collab";

export function useSharedList(sharedListId: MaybeRefOrGetter<string | null | undefined>) {
	const db = useFirestore();
	const user = useCurrentUser();
	const id = computed(() => {
		const raw = toValue(sharedListId)?.trim() ?? "";
		return isCollaborativeListId(raw) ? raw : "";
	});
	const listRef = shallowRef<DocumentReference | null>(null);
	watch(
		id,
		(nextId) => {
			listRef.value = nextId ? doc(db, SHARED_LISTS_COLLECTION, nextId) : null;
		},
		{ immediate: true },
	);
	const snapshot = useDocument(listRef);
	const pending = computed(() => Boolean(id.value) && snapshot.pending.value);
	const error = computed(() => snapshot.error.value ?? null);
	const parsed = computed(() => parseSharedList(snapshot.value));
	const view = computed((): CollaborativeListView | null => {
		const document = parsed.value;
		const sharedListId = id.value;
		const uid = user.value?.uid;
		if (!document || !sharedListId || !uid) return null;
		if (!document.memberUids.includes(uid)) return null;
		return toCollaborativeListView(sharedListId, document);
	});
	const notFound = computed(() => {
		if (!id.value) return true;
		if (pending.value) return false;
		if (error.value) return true;
		return !view.value;
	});

	return { id, pending, error, view, notFound };
}
