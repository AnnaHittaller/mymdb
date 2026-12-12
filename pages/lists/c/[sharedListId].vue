<script setup lang="ts">
import { collaborativeListPath, isCollaborativeListId } from "~/domain/user-document/listHelpers";

definePageMeta({
	middleware: "auth",
});

const route = useRoute();
const { lists, listBySharedListId } = useUserDocument();

const sharedListId = computed(() => String(route.params.sharedListId ?? ""));
const list = computed(() => listBySharedListId(sharedListId.value));
const { view: sharedView, pending: sharedPending, notFound: sharedNotFound } = useSharedList(sharedListId);

/** After accept/join, the pointer can lag behind the shared doc snapshot. */
const awaitingPointerSync = computed(() => {
	if (!isCollaborativeListId(sharedListId.value) || list.value) return false;
	if (lists.value.length === 0) return true;
	if (sharedPending.value) return true;
	return Boolean(sharedView.value);
});

const loading = computed(() => {
	if (!isCollaborativeListId(sharedListId.value)) return false;
	if (lists.value.length === 0) return true;
	if (awaitingPointerSync.value) return true;
	if (list.value && sharedPending.value) return true;
	return false;
});

const unavailable = computed(() => {
	if (loading.value) return false;
	if (!isCollaborativeListId(sharedListId.value) || !list.value) return true;
	return sharedNotFound.value;
});

watchEffect(() => {
	if (!list.value || unavailable.value) return;
	const canonical = collaborativeListPath(sharedListId.value);
	if (route.path !== canonical) {
		void navigateTo(canonical, { replace: true });
	}
});
</script>

<template>
	<p v-if="loading" class="text-lg text-fg-muted">{{ $t("common.loading") }}</p>
	<div v-else-if="unavailable" class="space-y-4">
		<Heading>{{ $t("lists.collab.listUnavailable") }}</Heading>
		<p class="text-lg text-fg-muted">{{ $t("lists.collab.listUnavailableHint") }}</p>
		<UButton size="lg" :label="$t('lists.collab.backToLists')" to="/lists" />
	</div>
	<ListDetailPage v-else-if="list" :list="list" />
</template>
