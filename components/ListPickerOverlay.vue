<script setup lang="ts">
import { browsingDrawerUi, browsingSlideoverUi } from "~/constants/browsingOverlayUi";
import type { ToggleMoviePayload } from "~/domain/user-document/createUserDocument";
import { sharedListHasItem } from "~/domain/collab/pointers";
import type { CollaborativeListView } from "~/types/collab";
import type { MediaType } from "~/types/catalog";
import type { UserList } from "~/types/list";
import { defaultMediaType } from "~/utils/catalogKey";

const props = defineProps<{
	moviePayload: ToggleMoviePayload;
	mediaType?: MediaType;
}>();

const open = defineModel<boolean>("open", { default: false });

const { listsForPicker: lists, isInList, toggleListMembership, listById } = useUserDocument();
const { notifyListError } = useListCapToast();
const collabApi = useCollabApi();

const sharedViews = ref(new Map<string, CollaborativeListView | null>());

const sharedListIds = computed(() =>
	lists.value
		.filter((list): list is UserList & { kind: "shared" } => list.kind === "shared")
		.map((list) => list.sharedListId),
);

function onSharedViewUpdate(sharedListId: string, view: CollaborativeListView | null) {
	const prev = sharedViews.value.get(sharedListId) ?? null;
	if (prev === view) return;
	if (
		prev
		&& view
		&& prev.updatedAt === view.updatedAt
		&& prev.items === view.items
	) {
		return;
	}
	const next = new Map(sharedViews.value);
	next.set(sharedListId, view);
	sharedViews.value = next;
}

function isInSharedList(list: UserList, id: string, mediaType: MediaType) {
	if (list.kind !== "shared") return false;
	return sharedListHasItem(sharedViews.value.get(list.sharedListId)?.items, id, mediaType);
}

function sharedViewForList(list: UserList) {
	if (list.kind !== "shared") return null;
	return sharedViews.value.get(list.sharedListId) ?? null;
}

const isDesktop = useIsDesktop();
const createOpen = ref(false);

const flyoutLists = computed(() => lists.value);

const baselineMembership = ref<Set<string>>(new Set());
const pendingMembership = ref<Set<string>>(new Set());

const resolvedMediaType = computed(() =>
	defaultMediaType(props.moviePayload.mediaType ?? props.mediaType),
);

function membershipSnapshot(): Set<string> {
	const id = props.moviePayload.id;
	const mediaType = resolvedMediaType.value;
	const next = new Set<string>();
	for (const list of lists.value) {
		if (list.kind === "shared") {
			if (isInSharedList(list, id, mediaType)) {
				next.add(list.id);
			}
		} else if (isInList(list.id, id, mediaType)) {
			next.add(list.id);
		}
	}
	return next;
}

function resetPendingMembership() {
	const snap = membershipSnapshot();
	baselineMembership.value = snap;
	pendingMembership.value = new Set(snap);
}

function togglePending(listId: string) {
	const next = new Set(pendingMembership.value);
	if (next.has(listId)) {
		next.delete(listId);
	} else {
		next.add(listId);
	}
	pendingMembership.value = next;
}

function isMemberPending(listId: string) {
	return pendingMembership.value.has(listId);
}

const flushing = ref(false);

async function flushPendingMembership() {
	if (flushing.value) return;
	flushing.value = true;
	try {
		const base = baselineMembership.value;
		const pending = pendingMembership.value;
		const touched = new Set([...base, ...pending]);
		for (const listId of touched) {
			if (base.has(listId) === pending.has(listId)) continue;
			const list = listById(listId);
			try {
				if (list?.kind === "shared") {
					const mediaType = resolvedMediaType.value;
					if (pending.has(listId)) {
						await collabApi.addItem(list.sharedListId, props.moviePayload);
					} else {
						await collabApi.removeItem(list.sharedListId, props.moviePayload.id, mediaType);
					}
				} else {
					await toggleListMembership(listId, props.moviePayload);
				}
			} catch (error) {
				if (!notifyListError(error)) {
					collabApi.notifyError(error, "lists.collab.itemError");
				}
			}
		}
	} finally {
		flushing.value = false;
	}
}

watch(open, async (isOpen, wasOpen) => {
	if (isOpen) {
		resetPendingMembership();
		return;
	}
	if (wasOpen) {
		await flushPendingMembership();
	}
});

function onCreateList(listId: string) {
	const next = new Set(pendingMembership.value);
	next.add(listId);
	pendingMembership.value = next;
}
</script>

<template>
	<ListPickerSharedSync
		v-for="sharedListId in sharedListIds"
		:key="sharedListId"
		:shared-list-id="sharedListId"
		@update="onSharedViewUpdate" />
	<USlideover
		v-if="isDesktop"
		v-model:open="open"
		:title="$t('lists.saveToList')"
		:description="$t('lists.saveToListDescription')"
		:ui="browsingSlideoverUi">
		<template #body>
			<ListPickerBody
				:lists="flyoutLists"
				:is-member="isMemberPending"
				:shared-view="sharedViewForList"
				@toggle="togglePending"
				@create="createOpen = true" />
		</template>
	</USlideover>
	<UDrawer
		v-else
		v-model:open="open"
		:title="$t('lists.saveToList')"
		:dismissible="true"
		:ui="browsingDrawerUi">
		<template #body>
			<ListPickerBody
				class="py-4"
				:lists="flyoutLists"
				:is-member="isMemberPending"
				:shared-view="sharedViewForList"
				@toggle="togglePending"
				@create="createOpen = true" />
		</template>
	</UDrawer>
	<CreateListModal
		v-model:open="createOpen"
		:use-drawer="!isDesktop"
		@created="onCreateList" />
</template>
