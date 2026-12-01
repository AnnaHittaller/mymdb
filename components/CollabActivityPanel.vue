<script setup lang="ts">
import { sharedActivityForUi } from "~/domain/collab/caps";
import { collabActivityMessage } from "~/domain/collab/activityMessage";
import type { CollaborativeListView } from "~/types/collab";

const props = defineProps<{
	view: CollaborativeListView | null;
}>();

const { t, locale } = useI18n();

const open = ref(false);

const events = computed(() => sharedActivityForUi(props.view?.activity ?? []));

function formatWhen(iso: string): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return "";
	return new Intl.DateTimeFormat(locale.value, {
		dateStyle: "medium",
		timeStyle: "short",
	}).format(date);
}
</script>

<template>
	<div
		v-if="view && events.length > 0"
		class="mb-6 rounded-lg border border-border-default bg-surface-inset">
		<button
			type="button"
			class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
			:aria-expanded="open"
			@click="open = !open">
			<span class="text-base font-medium text-fg-default">
				{{ $t("lists.collab.activityTitle") }}
			</span>
			<UIcon
				:name="open ? 'i-heroicons-chevron-up-20-solid' : 'i-heroicons-chevron-down-20-solid'"
				class="size-5 shrink-0 text-fg-muted"
				aria-hidden="true" />
		</button>
		<ul v-show="open" class="space-y-3 border-t border-border-default px-4 py-3">
			<li
				v-for="event in events"
				:key="`${event.at}-${event.type}-${'itemId' in event ? event.itemId : 'targetUid' in event ? event.targetUid : event.type}`"
				class="text-base text-fg-default">
				<time class="block text-sm text-fg-muted" :datetime="event.at">{{ formatWhen(event.at) }}</time>
				<span>{{ collabActivityMessage(event, t) }}</span>
			</li>
		</ul>
	</div>
</template>