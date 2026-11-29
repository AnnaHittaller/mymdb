<script setup lang="ts">
import { collaborativeListPath, isCollaborativeListId } from "~/domain/user-document/listHelpers";

definePageMeta({
	middleware: "auth",
});

const { t } = useI18n();
const route = useRoute();
const { lists, listBySharedListId } = useUserDocument();

const sharedListId = computed(() => String(route.params.sharedListId ?? ""));
const list = computed(() => listBySharedListId(sharedListId.value));
const { view: sharedView, pending: sharedPending } = useSharedList(sharedListId);

/** After accept/join, the pointer can lag behind the shared doc snapshot. */
const awaitingPointerSync = computed(() => {
	if (!isCollaborativeListId(sharedListId.value) || list.value) return false;
	if (lists.value.length === 0) return true;
	if (sharedPending.value) return true;
	return Boolean(sharedView.value);
});

watchEffect(() => {
	if (!isCollaborativeListId(sharedListId.value)) {
		throw createError({ statusCode: 404, statusMessage: t("lists.listNotFound") });
	}
	if (lists.value.length === 0) return;
	if (!list.value) {
		if (awaitingPointerSync.value) return;
		throw createError({ statusCode: 404, statusMessage: t("lists.listNotFound") });
	}
	const canonical = collaborativeListPath(sharedListId.value);
	if (route.path !== canonical) {
		void navigateTo(canonical, { replace: true });
	}
});
</script>

<template>
	<p v-if="!list" class="text-lg text-fg-muted">{{ $t("common.loading") }}</p>
	<ListDetailPage v-else :list="list" />
</template>
