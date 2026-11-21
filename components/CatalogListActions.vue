<script setup lang="ts">
import type { ToggleMoviePayload } from "~/domain/user-document/createUserDocument";

const props = defineProps<{
	payload: ToggleMoviePayload;
	block?: boolean;
	size?: "sm" | "md" | "lg";
}>();

const { isOnAnyList, isInWatchNext, setWatchNext } = useUserDocument();
const { notifyListError } = useListCapToast();

const pickerOpen = ref(false);

const mediaType = computed(() => props.payload.mediaType);

const onAnyList = computed(() =>
	isOnAnyList(props.payload.id, mediaType.value),
);
const inWatchNext = computed(() =>
	isInWatchNext(props.payload.id, mediaType.value),
);

async function toggleWatchNext() {
	try {
		await setWatchNext(props.payload, !inWatchNext.value);
	} catch (error) {
		notifyListError(error);
	}
}
</script>

<template>
	<div class="flex w-full gap-3" :class="block ? 'flex-col' : 'flex-row items-center'">
		<UButton
			variant="outline"
			color="primary"
			:label="$t('detail.saveToList')"
			:block="block"
			:size="size"
			@click="pickerOpen = true">
			<template #leading>
				<IconAddToList class="size-5 shrink-0" />
			</template>
		</UButton>
		<UButton
			variant="outline"
			color="primary"
			:icon="inWatchNext ? 'i-heroicons-play-circle-solid' : 'i-heroicons-play-circle'"
			:label="inWatchNext ? $t('detail.inWatchNext') : $t('detail.addWatchNext')"
			:block="block"
			:size="size"
			:class="onAnyList ? '' : ''"
			@click="toggleWatchNext" />
		<ListPickerOverlay v-model:open="pickerOpen" :movie-payload="payload" />
	</div>
</template>