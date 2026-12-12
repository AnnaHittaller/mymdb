<script setup lang="ts">
import { sharedActivityForUi } from "~/domain/collab/caps";
import { collabActivityMessage } from "~/domain/collab/activityMessage";
import {
	activityItemTitle,
	catalogKeysForActivityLocalization,
} from "~/domain/collab/activityItemTitles";
import type { CatalogUpdate } from "~/domain/user-document/createUserDocument";
import type { CollaborativeListView, SharedListActivityEvent } from "~/types/collab";
import { catalogKey } from "~/utils/catalogKey";

const props = defineProps<{
	view: CollaborativeListView | null;
}>();

const { t, locale } = useI18n();

const open = ref(false);

const events = computed(() => sharedActivityForUi(props.view?.activity ?? []));
const listItems = computed(() => props.view?.items ?? []);

const localizedItemTitles = ref<Record<string, string>>({});
let titleRequest = 0;

watch(
	() => [locale.value, listItems.value, events.value] as const,
	async ([language, items, uiEvents]) => {
		const request = ++titleRequest;
		const keys = catalogKeysForActivityLocalization(uiEvents, items);
		if (keys.length === 0) {
			localizedItemTitles.value = {};
			return;
		}
		try {
			const summaries = await $fetch<CatalogUpdate[]>("/api/catalog/summaries", {
				query: { entries: keys.join(","), language },
			});
			if (request !== titleRequest) return;
			const next: Record<string, string> = {};
			for (const summary of summaries) {
				if (!summary.title) continue;
				next[catalogKey(summary.id, summary.mediaType)] = summary.title;
			}
			localizedItemTitles.value = next;
		} catch {
			if (request !== titleRequest) return;
		}
	},
	{ immediate: true },
);

function activityMessage(event: SharedListActivityEvent): string {
	if (event.type === "item_added" || event.type === "item_removed") {
		return collabActivityMessage(event, t, {
			itemTitle: activityItemTitle(event, listItems.value, localizedItemTitles.value),
		});
	}
	return collabActivityMessage(event, t);
}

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
				<span>{{ activityMessage(event) }}</span>
			</li>
		</ul>
	</div>
</template>