<script setup lang="ts">
definePageMeta({
	middleware: "auth",
});

const { t } = useI18n();
const { lists, setListOrder } = useUserDocument();
const createOpen = ref(false);
const isDesktop = useIsDesktop();
const { isOffline } = useOfflineReady();

const reordering = ref(false);
const draftOrder = ref<string[]>([]);
const saving = ref(false);

function startReorder() {
	draftOrder.value = lists.value.map((list) => list.id);
	reordering.value = true;
}

function cancelReorder() {
	reordering.value = false;
	draftOrder.value = [];
}

async function commitReorder() {
	if (saving.value) return;
	saving.value = true;
	try {
		await setListOrder(draftOrder.value);
		reordering.value = false;
		draftOrder.value = [];
	} finally {
		saving.value = false;
	}
}

const orderDirty = computed(() => {
	if (!reordering.value) return false;
	const current = lists.value.map((list) => list.id).join();
	return draftOrder.value.join() !== current;
});

onBeforeRouteLeave((_to, _from, next) => {
	if (!orderDirty.value) {
		next();
		return;
	}
	const leave = import.meta.client && window.confirm(t("lists.reorderLeaveConfirm"));
	next(leave ? undefined : false);
});
</script>

<template>
	<div class="min-w-0 max-w-full">
		<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
			<Heading flush>{{ $t('lists.yourLists') }}</Heading>
			<div class="flex shrink-0 flex-wrap items-center gap-2">
				<template v-if="reordering">
					<UButton
						variant="outline"
						size="lg"
						:label="$t('common.cancel')"
						:disabled="saving"
						@click="cancelReorder" />
					<UButton
						variant="outline"
						size="lg"
						:label="$t('common.done')"
						:disabled="saving || isOffline"
						@click="commitReorder" />
				</template>
				<template v-else>
					<UButton
						v-if="lists.length > 1"
						variant="outline"
						size="lg"
						:label="$t('lists.reorderLists')"
						icon="i-heroicons-bars-3"
						:disabled="isOffline"
						:ui="{ leadingIcon: 'size-5' }"
						@click="startReorder" />
					<UButton
						variant="outline"
						size="lg"
						:label="$t('lists.addNew')"
						icon="i-heroicons-plus"
						:disabled="isOffline"
						:ui="{ leadingIcon: 'size-5' }"
						@click="createOpen = true" />
				</template>
			</div>
		</div>
		<p
			v-if="reordering"
			class="mb-4 rounded-lg border border-border-default bg-surface-inset px-3 py-2 text-base text-fg-muted">
			{{ $t('lists.reorderHint') }}
		</p>
		<UserListsSection
			v-model:reorder-ids="draftOrder"
			:limit="0"
			:show-heading="false"
			:reordering="reordering" />
		<CreateListModal v-model:open="createOpen" :use-drawer="!isDesktop" />
	</div>
</template>