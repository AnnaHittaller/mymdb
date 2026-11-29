<script setup lang="ts">
import { browsingModalUi } from "~/constants/browsingOverlayUi";
import { MAX_SHARED_LIST_MEMBERS } from "~/types/collab";

const open = defineModel<boolean>("open", { required: true });

const props = defineProps<{
	sharedListId: string;
	listName: string;
	memberCount: number;
}>();

const phase = ref<"loading" | "success" | "error">("loading");
const inviteUrl = ref("");
const { t } = useI18n();
const api = useCollabApi();
const { isOffline } = useOfflineReady();
const { shareUrl: nativeOrCopy, copyUrl } = useCatalogShare();

const canNativeShare = computed(
	() => import.meta.client && typeof navigator.share === "function",
);
const atCap = computed(() => props.memberCount >= MAX_SHARED_LIST_MEMBERS);
const dismissible = computed(() => phase.value !== "loading");

watch(open, (isOpen) => {
	if (!isOpen) return;
	inviteUrl.value = "";
	void createLink();
}, { immediate: true });

async function createLink() {
	phase.value = "loading";
	try {
		const result = await api.issueInvite(props.sharedListId);
		inviteUrl.value = result.url;
		phase.value = "success";
	} catch (error) {
		phase.value = "error";
		api.notifyError(error, "lists.collab.inviteError");
	}
}

async function copyLink() {
	if (!inviteUrl.value) return;
	await copyUrl(inviteUrl.value);
}

async function nativeShare() {
	if (!inviteUrl.value) return;
	await nativeOrCopy({
		url: inviteUrl.value,
		title: props.listName,
		text: t("lists.collab.inviteShareText", { name: props.listName }),
	});
}
</script>

<template>
	<UModal
		v-model:open="open"
		:title="$t('lists.collab.inviteTitle')"
		:dismissible="dismissible"
		:close="dismissible"
		:ui="browsingModalUi">
		<template #body>
			<div v-if="phase === 'loading'" class="flex items-center gap-3 text-base text-fg-muted">
				<UIcon name="i-heroicons-arrow-path" class="size-5 shrink-0 animate-spin" aria-hidden="true" />
				<span>{{ $t("lists.collab.inviteCreating") }}</span>
			</div>
			<div v-else-if="phase === 'error'" class="text-base text-fg-default">
				{{ $t("lists.collab.inviteError") }}
			</div>
			<div v-else class="space-y-3">
				<p class="text-base text-fg-muted">{{ $t("lists.collab.inviteIntro") }}</p>
				<p v-if="atCap" class="text-base text-fg-muted">{{ $t("lists.collab.inviteFull") }}</p>
				<p class="text-base text-fg-muted">{{ $t("lists.collab.inviteReady") }}</p>
				<UInput :model-value="inviteUrl" readonly class="w-full font-mono text-sm" />
				<p class="text-sm text-fg-muted">{{ $t("lists.collab.inviteRotateHint") }}</p>
			</div>
		</template>
		<template #footer>
			<div class="flex w-full flex-wrap justify-end gap-2">
				<UButton
					variant="outline"
					size="lg"
					:label="$t('common.close')"
					:disabled="phase === 'loading'"
					@click="open = false" />
				<UButton
					v-if="phase === 'error'"
					size="lg"
					:label="$t('common.tryAgain')"
					@click="createLink" />
				<template v-else-if="phase === 'success'">
					<UButton
						variant="outline"
						size="lg"
						:label="$t('lists.collab.inviteRotate')"
						:disabled="isOffline"
						@click="createLink" />
					<UButton
						v-if="canNativeShare"
						size="lg"
						:label="$t('lists.shareNative')"
						icon="i-heroicons-share"
						@click="nativeShare" />
					<UButton variant="outline" size="lg" :label="$t('lists.copyLink')" @click="copyLink" />
				</template>
			</div>
		</template>
	</UModal>
</template>
