<script setup lang="ts">
import type { CollaborativeListView } from "~/types/collab";

const props = defineProps<{
	sharedListId: string;
}>();

const emit = defineEmits<{
	update: [sharedListId: string, view: CollaborativeListView | null];
}>();

const { view } = useSharedList(() => props.sharedListId);

function viewSignature(v: CollaborativeListView | null): string {
	if (!v) return "";
	return `${v.updatedAt}:${v.items.length}`;
}

let lastSignature = "";

watch(
	view,
	(v) => {
		const signature = viewSignature(v);
		if (signature === lastSignature) return;
		lastSignature = signature;
		emit("update", props.sharedListId, v);
	},
	{ flush: "post" },
);
</script>

<template>
	<span class="hidden" aria-hidden="true" />
</template>