<script setup lang="ts">
import type { TrendingItem } from "~/types/catalog";
import { defaultMediaType } from "~/utils/catalogKey";
import { togglePayloadFromCatalog } from "~/utils/catalogMoviePayload";

const props = defineProps<{
	item: TrendingItem;
}>();

const { isOnAnyList, isInWatchNext, isSeen, setWatchNext, setSeen } = useUserDocument();
const { notifyListError } = useListCapToast();
const { shareCatalogTitle } = useCatalogShare();

const pickerOpen = ref(false);

const mediaType = computed(() => defaultMediaType(props.item.mediaType));

const moviePayload = computed(() =>
	togglePayloadFromCatalog(
		{
			id: props.item.id,
			mediaType: mediaType.value,
			title: props.item.title,
			rating: props.item.rating,
			poster: props.item.poster,
			genres: props.item.genres,
		},
		mediaType.value,
		props.item.genres,
	),
);

const onAnyList = computed(() => isOnAnyList(String(props.item.id), mediaType.value));
const inWatchNext = computed(() => isInWatchNext(String(props.item.id), mediaType.value));
const seen = computed(() => isSeen(String(props.item.id), mediaType.value));

const bookmarkClass = computed(() =>
	onAnyList.value ? "text-primary hover:text-primary/75" : "text-fg-subtle hover:text-primary",
);

const watchNextClass = computed(() =>
	inWatchNext.value
		? "text-primary hover:text-primary/75"
		: "text-fg-subtle hover:text-primary",
);

const seenClass = computed(() =>
	seen.value
		? "text-primary hover:text-primary/75"
		: "text-fg-subtle hover:text-primary",
);

async function toggleWatchNext() {
	try {
		await setWatchNext(moviePayload.value, !inWatchNext.value);
	} catch (error) {
		notifyListError(error);
	}
}

async function toggleSeen() {
	try {
		await setSeen(moviePayload.value, !seen.value);
	} catch (error) {
		notifyListError(error);
	}
}

async function onShare() {
	await shareCatalogTitle({
		id: props.item.id,
		mediaType: mediaType.value,
		title: props.item.title,
	});
}
</script>

<template>
	<div class="flex h-8 max-h-8 min-h-8 shrink-0 flex-nowrap items-center gap-4 pt-1">
		<MovieCardIconTooltip :text="$t('detail.saveToList')">
			<button
				type="button"
				class="flex h-8 cursor-pointer items-center leading-none transition-colors duration-200"
				:class="bookmarkClass"
				:aria-label="$t('detail.saveToList')"
				@click="pickerOpen = true">
				<IconAddToList class="size-7" />
			</button>
		</MovieCardIconTooltip>
		<MovieCardIconTooltip
			:text="inWatchNext ? $t('detail.removeWatchNext') : $t('detail.addWatchNext')">
			<button
				type="button"
				class="flex h-8 cursor-pointer items-center leading-none transition-colors duration-200"
				:class="watchNextClass"
				:aria-label="inWatchNext ? $t('detail.removeWatchNext') : $t('detail.addWatchNext')"
				@click="toggleWatchNext">
				<UIcon
					:name="inWatchNext ? 'i-heroicons-play-circle-solid' : 'i-heroicons-play-circle'"
					class="size-7" />
			</button>
		</MovieCardIconTooltip>
		<MovieCardIconTooltip :text="seen ? $t('detail.unmarkSeen') : $t('detail.markSeen')">
			<button
				type="button"
				class="flex h-8 cursor-pointer items-center leading-none transition-colors duration-200"
				:class="seenClass"
				:aria-label="seen ? $t('detail.unmarkSeen') : $t('detail.markSeen')"
				@click="toggleSeen">
				<UIcon
					:name="seen ? 'i-heroicons-check-badge-solid' : 'i-heroicons-check-badge'"
					class="size-7" />
			</button>
		</MovieCardIconTooltip>
		<MovieCardIconTooltip :text="$t('common.share')">
			<button
				type="button"
				class="flex h-8 cursor-pointer items-center leading-none text-fg-subtle transition-colors duration-200 hover:text-primary"
				:aria-label="$t('common.share')"
				@click="onShare">
				<UIcon name="i-heroicons-share" class="size-7" />
			</button>
		</MovieCardIconTooltip>
		<ListPickerOverlay v-model:open="pickerOpen" :movie-payload="moviePayload" />
	</div>
</template>