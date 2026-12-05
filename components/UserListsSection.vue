<script setup lang="ts">
import { HOME_FEATURED_LIST_COUNT } from "~/domain/user-document/listConstants";
import { listsByOrderedIds, listPath } from "~/domain/user-document/listHelpers";
import { systemListDisplayName } from "~/utils/systemListDisplayName";

const { t } = useI18n();

const props = withDefaults(
	defineProps<{
		/** 0 = show all */
		limit?: number;
		showHeading?: boolean;
		showSeeAll?: boolean;
		reordering?: boolean;
	}>(),
	{ limit: HOME_FEATURED_LIST_COUNT, showHeading: true, showSeeAll: false, reordering: false },
);

const reorderIds = defineModel<string[]>("reorderIds", { default: () => [] });

const { lists, moviesInList } = useUserDocument();

const orderedLists = computed(() =>
	props.reordering && reorderIds.value.length
		? listsByOrderedIds(lists.value, reorderIds.value)
		: lists.value,
);

const visibleLists = computed(() =>
	props.limit > 0 && !props.reordering ? orderedLists.value.slice(0, props.limit) : orderedLists.value,
);

const createOpen = ref(false);
const isDesktop = useIsDesktop();
const { isOffline } = useOfflineReady();

const sortableRoot = ref<HTMLElement | null>(null);
const handleRefs = new Map<string, HTMLButtonElement>();

function bindHandle(listId: string, el: unknown) {
	const node = el instanceof HTMLButtonElement ? el : null;
	if (node) {
		handleRefs.set(listId, node);
		return;
	}
	handleRefs.delete(listId);
}

function focusHandle(listId: string) {
	nextTick(() => {
		handleRefs.get(listId)?.focus();
	});
}

useSortableListGrid(sortableRoot, toRef(props, "reordering"), {
	handle: ".list-reorder-handle",
	getOrder: () => reorderIds.value,
	onReorder: (order) => {
		reorderIds.value = order;
	},
});

const GRID_ARROW_KEYS = {
	ArrowUp: "up",
	ArrowDown: "down",
	ArrowLeft: "left",
	ArrowRight: "right",
} as const;

function indexAfterGridArrow(
	index: number,
	direction: (typeof GRID_ARROW_KEYS)[keyof typeof GRID_ARROW_KEYS],
	columns: number,
	length: number,
): number | null {
	let target = index;
	if (direction === "up") target = index - columns;
	else if (direction === "down") target = index + columns;
	else if (direction === "left") {
		if (columns > 1 && index % columns === 0) return null;
		target = index - 1;
	} else {
		if (columns > 1 && ((index + 1) % columns === 0 || index + 1 >= length)) return null;
		target = index + 1;
	}
	if (target < 0 || target >= length) return null;
	return target;
}

function onHandleKeydown(event: KeyboardEvent, listId: string) {
	const direction = GRID_ARROW_KEYS[event.key as keyof typeof GRID_ARROW_KEYS];
	if (!direction) return;
	event.preventDefault();

	const columns = isDesktop.value ? 3 : 1;
	const order = [...reorderIds.value];
	const index = order.indexOf(listId);
	if (index < 0) return;
	const target = indexAfterGridArrow(index, direction, columns, order.length);
	if (target === null) return;
	const [entry] = order.splice(index, 1);
	order.splice(target, 0, entry!);
	reorderIds.value = order;
	focusHandle(listId);
}
</script>

<template>
	<div class="min-w-0 max-w-full pb-8">
		<div
			v-if="showHeading"
			class="mb-3 flex flex-wrap items-center justify-between gap-3 pt-4">
			<Heading flush>{{ $t('lists.yourLists') }}</Heading>
			<div class="flex shrink-0 flex-wrap items-center gap-2">
				<UButton
					v-if="showSeeAll && lists.length > limit"
					variant="outline"
					size="lg"
					:label="$t('lists.seeAll')"
					to="/lists" />
				<UButton
					variant="outline"
					size="lg"
					:label="$t('lists.addNew')"
					icon="i-heroicons-plus"
					:disabled="isOffline"
					:ui="{ leadingIcon: 'size-5' }"
					@click="createOpen = true" />
			</div>
		</div>
		<div
			ref="sortableRoot"
			class="flex flex-col gap-3 md:grid md:grid-cols-3 md:items-stretch md:gap-4">
			<div
				v-for="(list, index) in visibleLists"
				:key="list.id"
				data-sortable-item
				:data-list-id="list.id"
				class="min-w-0">
				<MovieCollectionCard
					:list="list"
					:title="systemListDisplayName(list, t)"
					:to="listPath(list, lists)"
					:list-id="list.id"
					:movies="moviesInList(list.id)"
					:interactive="!reordering"
					:featured-on-home="reordering && index < HOME_FEATURED_LIST_COUNT">
					<template v-if="reordering" #reorder-handle>
						<button
							:ref="(el) => bindHandle(list.id, el)"
							type="button"
							class="list-reorder-handle flex h-11 min-w-11 shrink-0 cursor-grab items-center justify-center gap-0 rounded-lg border border-border-default bg-surface-inset text-fg-muted shadow-sm transition-colors hover:border-primary/50 hover:bg-surface-overlay hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:cursor-grabbing"
							:aria-label="$t('lists.dragToReorder', { name: systemListDisplayName(list, t) })"
							@keydown="onHandleKeydown($event, list.id)">
							<UIcon name="i-heroicons-ellipsis-vertical" class="size-6" />
							<UIcon name="i-heroicons-ellipsis-vertical" class="size-6 -ml-4" />
						</button>
					</template>
				</MovieCollectionCard>
			</div>
		</div>
		<CreateListModal v-model:open="createOpen" :use-drawer="!isDesktop" />
	</div>
</template>
