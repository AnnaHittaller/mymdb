<script setup lang="ts">
import type { CollaborativeListView } from "~/types/collab";

const props = defineProps<{
	sharedListId: string;
}>();

const emit = defineEmits<{
	update: [sharedListId: string, view: CollaborativeListView | null];
}>();

const { view } = useSharedList(() => props.sharedListId);

watchEffect(() => {
	emit("update", props.sharedListId, view.value);
});
</script>

<template>
	<span class="hidden" aria-hidden="true" />
</template>