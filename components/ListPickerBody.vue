<script setup lang="ts">
import type { CollaborativeListView } from "~/types/collab";
import type { UserList } from "~/types/list";
import { systemListDisplayName } from "~/utils/systemListDisplayName";

const { t } = useI18n();

defineProps<{
	lists: UserList[];
	isMember: (listId: string) => boolean;
	sharedView?: (list: UserList) => CollaborativeListView | null | undefined;
}>();

const emit = defineEmits<{
	toggle: [listId: string];
	create: [];
}>();
</script>

<template>
	<div class="flex flex-col gap-2">
		<button
			v-for="list in lists"
			:key="list.id"
			type="button"
			class="flex w-full cursor-pointer items-center gap-2 rounded-lg border px-3 py-3 text-left text-lg font-medium transition-colors"
			:class="
				isMember(list.id)
					? 'border-primary bg-primary/5 text-fg-default hover:bg-primary/10'
					: 'border-border-default text-fg-default hover:border-primary/60 hover:bg-surface-overlay'
			"
			@click="emit('toggle', list.id)">
			<span class="min-w-0 truncate">{{ systemListDisplayName(list, t) }}</span>
			<SharedListChrome
				v-if="list.kind === 'shared'"
				class="ml-auto shrink-0"
				size="sm"
				:show-badge="false"
				:view="sharedView?.(list) ?? null" />
		</button>
		<UButton
			variant="outline"
			block
			size="xl"
			class="mt-2"
			:label="$t('lists.createNewList')"
			icon="i-heroicons-plus"
			:ui="{ leadingIcon: 'size-5' }"
			@click="emit('create')" />
	</div>
</template>
