<script setup lang="ts">
import type { ToggleMoviePayload } from "~/domain/user-document/createUserDocument";

const props = defineProps<{
	payload: ToggleMoviePayload | null;
}>();

const { t } = useI18n();

const route = useRoute();
const user = useCurrentUser();
const { isInWatchNext, isOnAnyList, setWatchNext } = useUserDocument();
const { notifyListError } = useListCapToast();
const { shareCatalogTitle } = useCatalogShare();

const pickerOpen = ref(false);

const loginTo = computed(() => ({
	path: "/login",
	query: { redirect: route.fullPath },
}));

const inWatchNext = computed(() => {
	const payload = props.payload;
	if (!payload) return false;
	return isInWatchNext(payload.id, payload.mediaType);
});

const watchNextLabel = computed(() =>
	inWatchNext.value ? t("detail.removeWatchNext") : t("detail.addWatchNext"),
);

const onAnyList = computed(() => {
	const payload = props.payload;
	if (!payload) return false;
	return isOnAnyList(String(payload.id), payload.mediaType ?? "movie");
});

const detailActionUi = {
	base: "!size-12 shrink-0 p-0",
	leadingIcon: "!size-6",
};

const activeIconButtonUi = `${detailActionUi.base} !border-primary !text-primary hover:!border-primary hover:!text-primary/75`;

const listButtonUi = computed(() => {
	if (!onAnyList.value) return detailActionUi;
	return {
		...detailActionUi,
		base: activeIconButtonUi,
	};
});

const watchNextButtonUi = computed(() => {
	if (!inWatchNext.value) return detailActionUi;
	return {
		...detailActionUi,
		base: activeIconButtonUi,
		leadingIcon: "!size-6 text-primary",
	};
});

async function toggleWatchNext() {
	const payload = props.payload;
	if (!payload) return;
	try {
		await setWatchNext(payload, !inWatchNext.value);
	} catch (error) {
		notifyListError(error);
	}
}

async function onShare() {
	const payload = props.payload;
	if (!payload) return;
	await shareCatalogTitle({
		id: payload.id,
		mediaType: payload.mediaType ?? "movie",
		title: payload.title,
	});
}
</script>

<template>
	<div>
		<div class="flex items-center justify-center gap-8">
			<MovieCardIconTooltip v-if="!user" :text="$t('detail.signInSaveList')">
				<UButton
					color="custom"
					variant="iconbutton"
					size="icon"
					square
					:ui="detailActionUi"
					:aria-label="$t('detail.signInSaveList')"
					:to="loginTo">
					<IconAddToList class="size-6" />
				</UButton>
			</MovieCardIconTooltip>
			<MovieCardIconTooltip v-else :text="$t('detail.saveToList')">
				<UButton
					color="custom"
					variant="iconbutton"
					size="icon"
					square
					:ui="listButtonUi"
					:aria-label="$t('detail.saveToList')"
					:disabled="!payload"
					@click="pickerOpen = true">
					<IconAddToList class="size-6" :class="onAnyList ? 'text-primary' : undefined" />
				</UButton>
			</MovieCardIconTooltip>

			<MovieCardIconTooltip v-if="!user" :text="$t('detail.signInWatchNext')">
				<UButton
					color="custom"
					variant="iconbutton"
					size="icon"
					square
					:ui="detailActionUi"
					icon="i-heroicons-play-circle"
					:aria-label="$t('detail.signInWatchNext')"
					:to="loginTo" />
			</MovieCardIconTooltip>
			<MovieCardIconTooltip v-else :text="watchNextLabel">
				<UButton
					color="custom"
					variant="iconbutton"
					size="icon"
					square
					:ui="watchNextButtonUi"
					:icon="inWatchNext ? 'i-heroicons-play-circle-solid' : 'i-heroicons-play-circle'"
					:aria-label="watchNextLabel"
					:disabled="!payload"
					@click="toggleWatchNext" />
			</MovieCardIconTooltip>

			<MovieCardIconTooltip :text="$t('common.share')">
				<UButton
					color="custom"
					variant="iconbutton"
					size="icon"
					square
					:ui="detailActionUi"
					icon="i-heroicons-share"
					:aria-label="$t('common.share')"
					@click="onShare" />
			</MovieCardIconTooltip>
		</div>
		<ListPickerOverlay v-if="payload" v-model:open="pickerOpen" :movie-payload="payload" />
	</div>
</template>