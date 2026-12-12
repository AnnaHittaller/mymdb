<script setup lang="ts">
import { collaborativeListPath } from "~/domain/user-document/listHelpers";
import { collabErrorCode } from "~/utils/collabErrorMessage";

definePageMeta({
	middleware: "auth",
});

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const api = useCollabApi();
const { isOffline } = useOfflineReady();
const { listBySharedListId } = useUserDocument();

const POINTER_WAIT_MS = 15_000;

async function waitForSharedPointer(sharedListId: string) {
	const deadline = Date.now() + POINTER_WAIT_MS;
	while (Date.now() < deadline) {
		if (listBySharedListId(sharedListId)) return;
		await new Promise((resolve) => setTimeout(resolve, 150));
	}
	throw new Error("pointer_timeout");
}

const token = computed(() => String(route.params.token ?? "").trim());
const status = ref<"joining" | "error" | "done">("joining");
const errorText = ref("");
const sharedListId = ref("");

async function accept() {
	if (!token.value) {
		status.value = "error";
		errorText.value = t("lists.collab.invalidInvite");
		return;
	}
	status.value = "joining";
	errorText.value = "";
	try {
		const result = await api.acceptInvite(token.value);
		sharedListId.value = result.sharedListId;
		markCollabPushPrompt();
		await waitForSharedPointer(result.sharedListId);
		await router.replace(collaborativeListPath(result.sharedListId));
	} catch (error) {
		if (error instanceof Error && error.message === "pointer_timeout") {
			errorText.value = t("lists.collab.joinError");
			status.value = "error";
			return;
		}
		const code = collabErrorCode(error);
		errorText.value =
			code === "member_cap"
				? t("lists.collab.memberCap")
				: code === "invalid_invite"
					? t("lists.collab.invalidInvite")
					: t("lists.collab.joinError");
		status.value = "error";
	}
}

onMounted(() => {
	void accept();
});
</script>

<template>
	<div class="min-w-0 max-w-full">
		<StackBackButton />
		<Heading>{{ $t("lists.collab.joinTitle") }}</Heading>
		<p v-if="status === 'joining'" class="flex items-center gap-3 text-lg text-fg-muted">
			<UIcon name="i-heroicons-arrow-path" class="size-5 shrink-0 animate-spin" aria-hidden="true" />
			{{ $t("lists.collab.joining") }}
		</p>
		<div v-else class="space-y-4">
			<p class="text-lg text-fg-default">{{ errorText }}</p>
			<div class="flex flex-wrap gap-2">
				<UButton size="lg" :label="$t('common.tryAgain')" :disabled="isOffline" @click="accept" />
				<UButton
					v-if="sharedListId"
					variant="outline"
					size="lg"
					:label="$t('lists.collab.openList')"
					:to="collaborativeListPath(sharedListId)" />
			</div>
		</div>
	</div>
</template>
