<script setup lang="ts">
import { browsingModalUi } from "~/constants/browsingOverlayUi";
import { sharedMembersInDisplayOrder, type SharedMemberView } from "~/domain/collab/pointers";
import type { CollaborativeListView } from "~/types/collab";

const open = defineModel<boolean>("open", { required: true });

const props = defineProps<{
	view: CollaborativeListView;
	viewerUid: string;
}>();

const emit = defineEmits<{
	left: [];
}>();

const api = useCollabApi();
const { isOffline } = useOfflineReady();
const { t } = useI18n();
const busy = ref(false);
const confirm = ref<{ action: "kick" | "transfer"; member: SharedMemberView } | null>(null);
const title = computed(() => (confirm.value ? "" : t("lists.collab.membersTitle")));

const members = computed(() => sharedMembersInDisplayOrder(props.view));
const isOwner = computed(() => props.view.ownerUid === props.viewerUid);
const editors = computed(() => members.value.filter((member) => member.role === "editor"));

function roleLabel(member: SharedMemberView) {
	return member.role === "owner" ? t("lists.collab.roleOwner") : t("lists.collab.roleEditor");
}

async function kick(member: SharedMemberView) {
	if (busy.value) return;
	busy.value = true;
	try {
		await api.kickMember(props.view.sharedListId, member.uid);
		confirm.value = null;
	} catch (error) {
		api.notifyError(error, "lists.collab.leaveError");
	} finally {
		busy.value = false;
	}
}

async function transfer(member: SharedMemberView, leaveFormerOwner: boolean) {
	if (busy.value) return;
	busy.value = true;
	try {
		await api.transferOwnership(props.view.sharedListId, member.uid, leaveFormerOwner);
		confirm.value = null;
		if (leaveFormerOwner) {
			open.value = false;
			emit("left");
		}
	} catch (error) {
		api.notifyError(error, "lists.collab.leaveError");
	} finally {
		busy.value = false;
	}
}
</script>

<template>
	<UModal
		v-model:open="open"
		:title="title"
		:ui="browsingModalUi">
		<template #body>
			<div v-if="confirm?.action === 'kick'" class="space-y-2">
				<p class="text-xl font-semibold text-fg-default">
					{{ $t("lists.collab.kickTitle", { name: confirm.member.displayName }) }}
				</p>
				<p class="text-base text-fg-muted">{{ $t("lists.collab.kickBody") }}</p>
			</div>
			<div v-else-if="confirm?.action === 'transfer'" class="space-y-2">
				<p class="text-xl font-semibold text-fg-default">
					{{ $t("lists.collab.transferTitle", { name: confirm.member.displayName }) }}
				</p>
				<p class="text-base text-fg-muted">{{ $t("lists.collab.transferBody") }}</p>
			</div>
			<div v-else class="flex flex-col gap-3">
				<p v-if="isOwner && editors.length === 0" class="text-base text-fg-muted">
					{{ $t("lists.collab.transferDisabled") }}
				</p>
				<div
					v-for="member in members"
					:key="member.uid"
					class="flex min-w-0 items-center gap-3 rounded-lg border border-border-default bg-surface-inset px-3 py-2">
					<UAvatar
						:alt="member.displayName"
						:ui="{ root: 'size-9 border border-border-default bg-surface-page', fallback: 'text-sm font-semibold text-primary' }" />
					<div class="min-w-0 flex-1">
						<p class="truncate text-base font-medium text-fg-default">
							{{ member.displayName }}
							<span v-if="member.uid === viewerUid" class="text-fg-muted">· {{ $t("lists.collab.you") }}</span>
						</p>
						<p class="text-sm text-fg-muted">{{ roleLabel(member) }}</p>
					</div>
					<div v-if="isOwner && member.uid !== viewerUid" class="flex shrink-0 flex-wrap justify-end gap-1">
						<UButton
							variant="outline"
							size="sm"
							:label="$t('lists.collab.transfer')"
							:disabled="isOffline"
							@click="confirm = { action: 'transfer', member }" />
						<UButton
							color="error"
							variant="outline"
							size="sm"
							:label="$t('lists.collab.kick')"
							:disabled="isOffline"
							@click="confirm = { action: 'kick', member }" />
					</div>
				</div>
			</div>
		</template>
		<template #footer>
			<div class="flex w-full flex-wrap justify-end gap-2">
				<template v-if="confirm?.action === 'kick'">
					<UButton variant="outline" size="lg" :label="$t('common.cancel')" @click="confirm = null" />
					<UButton
						color="error"
						size="lg"
						:label="$t('lists.collab.kick')"
						:loading="busy"
						@click="kick(confirm.member)" />
				</template>
				<template v-else-if="confirm?.action === 'transfer'">
					<UButton variant="outline" size="lg" :label="$t('common.cancel')" @click="confirm = null" />
					<UButton
						variant="outline"
						size="lg"
						:label="$t('lists.collab.transferAndLeave')"
						:loading="busy"
						:disabled="isOffline"
						@click="transfer(confirm.member, true)" />
					<UButton
						size="lg"
						:label="$t('lists.collab.transferConfirm')"
						:loading="busy"
						@click="transfer(confirm.member, false)" />
				</template>
				<UButton v-else variant="outline" size="lg" :label="$t('common.close')" @click="open = false" />
			</div>
		</template>
	</UModal>
</template>
