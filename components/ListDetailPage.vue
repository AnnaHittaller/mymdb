<script setup lang="ts">
import { refDebounced } from "@vueuse/core";
import { discoverFilterContent } from "~/constants/discoverFilterUi";
import { browsingModalUi } from "~/constants/browsingOverlayUi";
import { MOVIE_SEARCH_DEBOUNCE_MS } from "~/composables/useMovieSearch";
import { collaborativeListPath, listPath } from "~/domain/user-document/listHelpers";
import { sharedItemsAsUserMovies } from "~/domain/collab/pointers";
import type { UserList } from "~/types/list";
import type { UserMovie } from "~/types/movie";
import { mergeGenreNames } from "~/utils/filterLibraryMovies";
import { defaultMediaType } from "~/utils/catalogKey";
import { systemListDisplayName } from "~/utils/systemListDisplayName";

const props = defineProps<{
	list: UserList;
}>();

const { t, locale } = useI18n();

const { moviesInList, renameList, deleteList, removeFromList, seenKeys, cloneCustomList, lists, listById } =
	useUserDocument();
const router = useRouter();
const route = useRoute();
const user = useCurrentUser();
const { isOffline } = useOfflineReady();
const collabApi = useCollabApi();
const { notifyListError } = useListCapToast();
const toast = useToast();
const sharedListId = computed(() => (props.list.kind === "shared" ? props.list.sharedListId : ""));
const { view: sharedView, pending: sharedPending, notFound: sharedNotFound } = useSharedList(sharedListId);

watchEffect(() => {
	if (props.list.kind !== "shared" || sharedPending.value) return;
	if (sharedNotFound.value) {
		throw createError({ statusCode: 404, statusMessage: t("lists.listNotFound") });
	}
});

const filterMenuControl = { highlightOnHover: true };
const filterSwitchUi = { base: "cursor-pointer" };
const filterFieldClass = "w-full min-w-0";
const listFilterGridClass
	= "grid w-full min-w-0 gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,11rem),1fr))]";
const listHeaderBarClass
	= "mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-3 pb-4 max-[499px]:flex-col max-[499px]:items-stretch";
const listActionsClass
	= "flex max-w-full flex-wrap items-center gap-2 max-[499px]:grid max-[499px]:w-full max-[499px]:grid-cols-2 max-[499px]:gap-2";
const listActionBtnClass = "max-[499px]:w-full max-[499px]:justify-center";

type GenreList = {
	genres: { id: number; name: string }[];
};

const editing = ref(false);
const draftName = ref("");
const deleteConfirmOpen = ref(false);
const deleting = ref(false);
const shareOpen = ref(false);
const convertOpen = ref(false);
const converting = ref(false);
const inviteOpen = ref(false);
const membersOpen = ref(false);
const leaveOpen = ref(false);
const leaving = ref(false);
const duplicateOpen = ref(false);
const duplicateName = ref("");
const duplicating = ref(false);

const canDuplicate = computed(() => props.list.kind === "custom" || props.list.kind === "shared");
const POINTER_WAIT_MS = 15_000;

async function waitForListPointer(listId: string) {
	const deadline = Date.now() + POINTER_WAIT_MS;
	while (Date.now() < deadline) {
		if (listById(listId)) return;
		await new Promise((resolve) => setTimeout(resolve, 150));
	}
	throw new Error("pointer_timeout");
}

function notifySkippedCap(skippedCap: number) {
	if (skippedCap <= 0) return;
	toast.add({
		title: t("lists.duplicateSuccess"),
		description:
			skippedCap === 1 ? t("lists.importOverCapOne") : t("lists.importOverCapCount", { count: skippedCap }),
		color: "neutral",
		duration: 8_000,
	});
}

watch(duplicateOpen, (open) => {
	if (!open) return;
	duplicateName.value = displayTitle.value;
});

const viewerUid = computed(() => user.value?.uid ?? "");
const isOwner = computed(() => Boolean(sharedView.value && viewerUid.value === sharedView.value.ownerUid));
const isEditor = computed(() =>
	Boolean(
		sharedView.value
		&& viewerUid.value
		&& sharedView.value.memberUids.includes(viewerUid.value)
		&& !isOwner.value,
	),
);

watch(
	() => route.query.invite,
	(value) => {
		if (props.list.kind !== "shared" || value !== "1") return;
		inviteOpen.value = true;
		const query = { ...route.query };
		delete query.invite;
		void router.replace({ path: route.path, query });
	},
	{ immediate: true },
);

const listMovies = computed(() => {
	if (props.list.kind === "shared") {
		return sharedItemsAsUserMovies(sharedView.value?.items ?? []);
	}
	return moviesInList(props.list.id);
});
const collaborative = computed(() => props.list.kind === "shared");
const showListBody = computed(() => !collaborative.value || Boolean(sharedView.value));
const { state: filterState, filteredMovies, filtersActive, clearFilters } = useLibraryListFilters(
	listMovies,
	seenKeys,
);

const searchTerm = ref("");
const debouncedSearchTerm = refDebounced(searchTerm, MOVIE_SEARCH_DEBOUNCE_MS);

watch(debouncedSearchTerm, (value) => {
	filterState.titleQuery = value;
}, { immediate: true });

const { data: movieGenreList } = await useFetch<GenreList>("/api/movies/genres", {
	key: computed(() => `list-movie-genres-${locale.value}`),
	query: computed(() => ({ language: locale.value })),
	watch: [locale],
});
const { data: tvGenreList } = await useFetch<GenreList>("/api/tv/genres", {
	key: computed(() => `list-tv-genres-${locale.value}`),
	query: computed(() => ({ language: locale.value })),
	watch: [locale],
});

const mergedGenreNames = computed(() =>
	mergeGenreNames(
		movieGenreList.value?.genres ?? [],
		tvGenreList.value?.genres ?? [],
	),
);

const genreItems = computed(() =>
	mergedGenreNames.value.map((name) => ({ label: name, value: name })),
);

const displayTitle = computed(() => {
	if (collaborative.value) {
		return sharedView.value?.name || props.list.name;
	}
	return systemListDisplayName(props.list, t);
});

const countLabel = computed(() => {
	const n = listMovies.value.length;
	return n === 1 ? t("lists.titleCountOne") : t("lists.titleCount", { count: n });
});

const showingLabel = computed(() => {
	if (!filtersActive.value) return "";
	const n = filteredMovies.value.length;
	return n === 1 ? t("lists.showingTitleOne") : t("lists.showingTitleCount", { count: n });
});

type FilterChip = {
	id: string;
	label: string;
	removeLabel: string;
};

const filterChips = computed<FilterChip[]>(() => {
	const chips: FilterChip[] = [];
	const title = filterState.titleQuery.trim();
	if (title) {
		chips.push({
			id: "title",
			label: t("lists.filterChipTitle", { query: title }),
			removeLabel: t("lists.clearTitleFilter"),
		});
	}
	if (filterState.media !== "all") {
		const label = filterState.media === "tv" ? t("common.shows") : t("common.movies");
		chips.push({
			id: "media",
			label,
			removeLabel: t("lists.showAllMedia"),
		});
	}
	for (const name of filterState.genreNames) {
		chips.push({
			id: `genre-${name}`,
			label: name,
			removeLabel: t("lists.removeGenre", { name }),
		});
	}
	if (filterState.hideSeen) {
		chips.push({
			id: "hide-seen",
			label: t("lists.filterChipHideSeen"),
			removeLabel: t("lists.clearHideSeen"),
		});
	}
	return chips;
});

watch(
	() => (collaborative.value ? displayTitle.value : props.list.name),
	(name) => {
		draftName.value = name;
	},
	{ immediate: true },
);

function startEdit() {
	editing.value = true;
	draftName.value = props.list.name;
}

function doneEdit() {
	editing.value = false;
}

async function commitRename() {
	const trimmed = draftName.value.trim();
	if (!trimmed) {
		doneEdit();
		return;
	}
	if (props.list.kind === "shared") {
		const current = sharedView.value?.name || props.list.name;
		if (trimmed !== current) {
			try {
				await collabApi.renameList(props.list.sharedListId, trimmed);
			} catch (error) {
				collabApi.notifyError(error, "lists.collab.renameError");
			}
		}
		doneEdit();
		return;
	}
	if (!props.list.renamable) {
		doneEdit();
		return;
	}
	if (trimmed !== props.list.name) {
		await renameList(props.list.id, trimmed);
	}
	doneEdit();
}

async function confirmDeleteList() {
	if (props.list.kind === "system") return;
	deleting.value = true;
	try {
		if (props.list.kind === "shared") {
			await collabApi.deleteList(props.list.sharedListId);
		} else {
			await deleteList(props.list.id);
		}
		deleteConfirmOpen.value = false;
		await router.push("/lists");
	} catch (error) {
		if (props.list.kind === "shared") {
			collabApi.notifyError(error, "lists.collab.convertError");
		}
	} finally {
		deleting.value = false;
	}
}

async function convertToCollaborative() {
	if (props.list.kind !== "custom" || converting.value) return;
	converting.value = true;
	try {
		const view = await collabApi.convertList(props.list.id);
		convertOpen.value = false;
		await router.replace({
			path: collaborativeListPath(view.sharedListId),
			query: { invite: "1" },
		});
	} catch (error) {
		collabApi.notifyError(error, "lists.collab.convertError");
	} finally {
		converting.value = false;
	}
}

async function confirmLeave() {
	if (props.list.kind !== "shared" || leaving.value) return;
	leaving.value = true;
	try {
		await collabApi.leaveList(props.list.sharedListId);
		leaveOpen.value = false;
		await router.push("/lists");
	} catch (error) {
		collabApi.notifyError(error, "lists.collab.leaveError");
	} finally {
		leaving.value = false;
	}
}

function onTransferredAndLeft() {
	void router.push("/lists");
}

async function navigateToClonedList(listId: string) {
	await waitForListPointer(listId);
	const target = listById(listId);
	if (!target) {
		throw new Error("pointer_timeout");
	}
	await router.push(listPath(target, lists.value));
}

async function confirmDuplicate() {
	const trimmed = duplicateName.value.trim();
	if (!trimmed || duplicating.value || !canDuplicate.value) return;
	duplicating.value = true;
	try {
		let listId: string;
		let skippedCap = 0;
		if (props.list.kind === "shared") {
			const result = await collabApi.cloneList(props.list.sharedListId, trimmed);
			listId = result.listId;
			skippedCap = result.skippedCap;
		} else {
			const result = await cloneCustomList(props.list.id, trimmed);
			if (!result) return;
			listId = result.listId;
			skippedCap = result.skippedCap;
		}
		duplicateOpen.value = false;
		notifySkippedCap(skippedCap);
		await navigateToClonedList(listId);
	} catch (error) {
		if (error instanceof Error && error.message === "pointer_timeout") {
			toast.add({
				title: t("lists.duplicateError"),
				color: "error",
				duration: 8_000,
			});
			return;
		}
		if (!notifyListError(error)) {
			if (props.list.kind === "shared") {
				collabApi.notifyError(error, "lists.duplicateError");
			} else {
				toast.add({
					title: t("lists.duplicateError"),
					color: "error",
					duration: 8_000,
				});
			}
		}
	} finally {
		duplicating.value = false;
	}
}

async function removeMovie(movie: UserMovie) {
	const mediaType = defaultMediaType(movie.mediaType);
	if (props.list.kind === "shared") {
		try {
			await collabApi.removeItem(props.list.sharedListId, movie.id, mediaType);
		} catch (error) {
			collabApi.notifyError(error, "lists.collab.itemError");
		}
		return;
	}
	await removeFromList(props.list.id, movie.id, mediaType);
}

function onClearSearch() {
	searchTerm.value = "";
}

function removeFilterChip(chipId: string) {
	if (chipId === "title") {
		searchTerm.value = "";
		return;
	}
	if (chipId === "media") {
		filterState.media = "all";
		return;
	}
	if (chipId === "hide-seen") {
		filterState.hideSeen = false;
		return;
	}
	if (chipId.startsWith("genre-")) {
		const name = chipId.slice("genre-".length);
		filterState.genreNames = filterState.genreNames.filter((genre) => genre !== name);
	}
}

function onClearFilters() {
	searchTerm.value = "";
	clearFilters();
}
</script>

<template>
	<div class="min-w-0 max-w-full">
		<div class="flex flex-col gap-1 max-md:gap-0">
			<StackBackButton />
			<div :class="listHeaderBarClass">
				<div class="flex w-fit min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-2">
					<Heading
						v-if="!editing || (!list.renamable && !collaborative)"
						flush
						class="inline-block w-fit min-w-0 max-w-full">
						<span>{{ displayTitle }}</span>
						<span v-if="showListBody" class="ml-2 text-xl font-normal text-fg-muted">[{{ countLabel }}]</span>
						<span
							v-if="collaborative && showListBody"
							class="ml-2 text-xl font-normal text-primary">
							[{{ $t("lists.collaborativeBadge") }}]
						</span>
					</Heading>
					<UInput
						v-if="editing && (list.renamable || collaborative)"
						v-model="draftName"
						size="xl"
						class="min-w-48 flex-1"
						:maxlength="60"
						@keydown.enter.prevent="commitRename" />
					<SharedListChrome
						v-if="collaborative && !editing"
						class="shrink-0"
						:view="sharedView"
						size="lg"
						:show-badge="false" />
				</div>
				<div :class="listActionsClass">
				<template v-if="collaborative">
					<UButton
						v-if="isOwner && !editing"
						variant="outline"
						size="lg"
						:class="listActionBtnClass"
						:label="$t('lists.collab.inviteToCollaborate')"
						icon="i-heroicons-user-plus"
						:disabled="isOffline"
						@click="inviteOpen = true" />
					<UButton
						v-if="sharedView && !editing"
						variant="outline"
						size="lg"
						:class="listActionBtnClass"
						:label="$t('lists.collab.membersTitle')"
						icon="i-heroicons-users"
						@click="membersOpen = true" />
					<UButton
						v-if="isOwner && !editing"
						variant="outline"
						size="lg"
						:class="listActionBtnClass"
						:label="$t('common.share')"
						icon="i-heroicons-share"
						:disabled="isOffline"
						@click="shareOpen = true" />
					<UButton
						v-if="!editing"
						variant="outline"
						size="lg"
						:class="listActionBtnClass"
						:label="$t('lists.editList')"
						icon="i-heroicons-pencil-square"
						:disabled="isOffline"
						@click="startEdit" />
					<UButton
						v-if="isEditor && !editing"
						variant="outline"
						size="lg"
						:class="listActionBtnClass"
						:label="$t('lists.collab.leave')"
						:disabled="isOffline"
						@click="leaveOpen = true" />
					<template v-if="editing">
						<UButton
							variant="outline"
							size="lg"
							:class="listActionBtnClass"
							:label="$t('common.done')"
							@click="commitRename" />
						<UButton
							v-if="sharedView"
							variant="outline"
							size="lg"
							:class="listActionBtnClass"
							:label="$t('lists.duplicateList')"
							icon="i-heroicons-document-duplicate"
							:disabled="isOffline"
							@click="duplicateOpen = true" />
						<UButton
							v-if="isOwner"
							color="error"
							variant="outline"
							size="lg"
							:class="listActionBtnClass"
							:label="$t('lists.deleteList')"
							:disabled="isOffline"
							@click="deleteConfirmOpen = true" />
					</template>
				</template>
				<template v-else>
					<UButton
						v-if="!editing && list.kind === 'custom'"
						variant="outline"
						size="lg"
						:class="listActionBtnClass"
						:label="$t('lists.collab.inviteToCollaborate')"
						icon="i-heroicons-user-plus"
						:disabled="isOffline"
						@click="convertOpen = true" />
					<UButton
						v-if="!editing"
						variant="outline"
						size="lg"
						:class="listActionBtnClass"
						:label="$t('common.share')"
						icon="i-heroicons-share"
						:disabled="isOffline"
						@click="shareOpen = true" />
					<UButton
						v-if="!editing"
						variant="outline"
						size="lg"
						:class="listActionBtnClass"
						:label="$t('lists.editList')"
						icon="i-heroicons-pencil-square"
						:disabled="isOffline"
						@click="startEdit" />
					<template v-if="editing">
						<UButton
							variant="outline"
							size="lg"
							:class="listActionBtnClass"
							:label="$t('common.done')"
							@click="list.renamable ? commitRename() : doneEdit()" />
						<UButton
							v-if="list.kind === 'custom'"
							variant="outline"
							size="lg"
							:class="listActionBtnClass"
							:label="$t('lists.duplicateList')"
							icon="i-heroicons-document-duplicate"
							:disabled="isOffline"
							@click="duplicateOpen = true" />
						<UButton
							v-if="list.kind === 'custom'"
							color="error"
							variant="outline"
							size="lg"
							:class="listActionBtnClass"
							:label="$t('lists.deleteList')"
							@click="deleteConfirmOpen = true" />
					</template>
				</template>
			</div>
		</div>
		</div>
		<template v-if="collaborative && !showListBody">
			<p class="text-lg text-fg-muted">{{ $t("common.loading") }}</p>
		</template>
		<template v-else>
		<CollabActivityPanel v-if="collaborative" :view="sharedView" />
		<CatalogSearchInput
			v-model="searchTerm"
			:placeholder="$t('lists.filterTitle')"
			:aria-label="$t('lists.filterAria')"
			name="list-title-filter"
			trailing-icon="i-heroicons-funnel-20-solid"
			:trailing-icon-label="$t('lists.filterTrailing')"
			class="mb-4"
			@clear="onClearSearch" />
		<div :class="[listFilterGridClass, 'mb-10']">
			<LibraryMediaToggle v-model="filterState.media" class="min-w-0" />
			<USelectMenu
				v-model="filterState.genreNames"
				v-bind="filterMenuControl"
				:content="discoverFilterContent"
				:items="genreItems"
				value-key="value"
				multiple
				:placeholder="$t('lists.anyGenresPlaceholder')"
				:class="filterFieldClass">
				<template #default>
					<span class="truncate text-fg-default">{{ $t("lists.anyGenresPlaceholder") }}</span>
				</template>
			</USelectMenu>
			<div
				class="flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-lg border border-border-default bg-surface-inset px-3 py-2">
				<span class="text-base font-medium text-fg-default">{{ $t("lists.bestRatingFirst") }}</span>
				<USwitch
					v-model="filterState.sortByBestRating"
					:ui="filterSwitchUi"
					:aria-label="$t('lists.sortByRating')" />
			</div>
			<div
				class="flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-lg border border-border-default bg-surface-inset px-3 py-2">
				<span class="text-base font-medium text-fg-default">{{ $t("lists.hideSeen") }}</span>
				<USwitch
					v-model="filterState.hideSeen"
					:ui="filterSwitchUi"
					:aria-label="$t('lists.hideSeenAria')" />
			</div>
		</div>
		<div v-if="filtersActive" class="mb-6 flex flex-wrap items-center gap-2">
			<p class="w-full text-base font-medium text-fg-muted">
				{{ $t("lists.activeFilters") }}
			</p>
			<DiscoverFilterChip
				v-for="chip in filterChips"
				:key="chip.id"
				:label="chip.label"
				:remove-label="chip.removeLabel"
				@remove="removeFilterChip(chip.id)" />
			<UButton
				:label="$t('common.clearAll')"
				variant="outline"
				size="lg"
				class="ml-auto sm:ml-0"
				@click="onClearFilters" />
		</div>
		<div class="flex flex-col items-stretch">
			<p v-if="showingLabel" class="mb-2 text-base text-fg-muted">
				{{ showingLabel }}
			</p>
			<Heading v-if="debouncedSearchTerm.trim() !== ''">{{ $t("common.results") }}</Heading>
			<p v-if="filtersActive && filteredMovies.length === 0" class="text-xl md:text-2xl">
				{{ $t("lists.noMatchingResults") }}
			</p>
			<p v-if="listMovies.length === 0" class="text-xl md:text-2xl">{{ $t("lists.listEmpty") }}</p>
			<div v-if="filteredMovies.length > 0" class="movie-grid">
				<MovieCard
					v-for="movie in filteredMovies"
					:key="`${defaultMediaType(movie.mediaType)}-${movie.id}`"
					:movie="movie"
					:media-type="defaultMediaType(movie.mediaType)"
					:list-id="list.id"
					:editing="editing"
					show-media-type
					@remove-from-list="removeMovie(movie)" />
			</div>
		</div>
		</template>
		<ShareListModal
			v-if="!collaborative || isOwner"
			v-model:open="shareOpen"
			:list-id="list.id"
			:list-name="displayTitle" />
		<UModal v-model:open="convertOpen" :title="$t('lists.collab.convertTitle')" :ui="browsingModalUi">
			<template #body>
				<p class="text-base text-fg-muted">
					{{ $t("lists.collab.convertBody") }}
				</p>
			</template>
			<template #footer>
				<div class="flex w-full justify-end gap-2">
					<UButton variant="outline" size="lg" :label="$t('common.cancel')" @click="convertOpen = false" />
					<UButton size="lg" :label="$t('lists.collab.convertConfirm')" :loading="converting" @click="convertToCollaborative" />
				</div>
			</template>
		</UModal>
		<CollabInviteModal
			v-if="list.kind === 'shared'"
			v-model:open="inviteOpen"
			:shared-list-id="list.sharedListId"
			:list-name="displayTitle"
			:member-count="sharedView?.memberUids.length ?? 0" />
		<CollabMembersModal
			v-if="sharedView && viewerUid"
			v-model:open="membersOpen"
			:view="sharedView"
			:viewer-uid="viewerUid"
			@left="onTransferredAndLeft" />
		<UModal v-model:open="leaveOpen" :title="$t('lists.collab.leaveTitle')" :ui="browsingModalUi">
			<template #body>
				<p class="text-base text-fg-muted">
					{{ $t("lists.collab.leaveBody") }}
				</p>
			</template>
			<template #footer>
				<div class="flex w-full justify-end gap-2">
					<UButton variant="outline" size="lg" :label="$t('common.cancel')" @click="leaveOpen = false" />
					<UButton color="error" size="lg" :label="$t('lists.collab.leaveConfirm')" :loading="leaving" @click="confirmLeave" />
				</div>
			</template>
		</UModal>
		<UModal v-model:open="duplicateOpen" :title="$t('lists.duplicateTitle')" :ui="browsingModalUi">
			<template #body>
				<p class="mb-4 text-base text-fg-muted">
					{{ $t("lists.duplicateBody") }}
				</p>
				<UInput
					v-model="duplicateName"
					size="xl"
					:placeholder="$t('lists.listNamePlaceholder')"
					:maxlength="60"
					autofocus
					:ui="{ base: 'text-base' }"
					@keydown.enter.prevent="confirmDuplicate" />
			</template>
			<template #footer>
				<div class="flex w-full justify-end gap-2">
					<UButton variant="outline" size="lg" :label="$t('common.cancel')" @click="duplicateOpen = false" />
					<UButton
						size="lg"
						:label="$t('lists.duplicateConfirm')"
						:loading="duplicating"
						:disabled="duplicateName.trim() === ''"
						@click="confirmDuplicate" />
				</div>
			</template>
		</UModal>
		<UModal
			v-model:open="deleteConfirmOpen"
			:title="collaborative ? $t('lists.collab.deleteSharedTitle') : $t('lists.deleteListTitle')"
			:ui="browsingModalUi">
			<template #body>
				<p class="text-base text-fg-muted">
					{{ collaborative ? $t("lists.collab.deleteSharedBody") : $t("lists.deleteKeepTitles") }}
				</p>
			</template>
			<template #footer>
				<div class="flex w-full justify-end gap-2">
					<UButton variant="outline" size="lg" :label="$t('common.cancel')" @click="deleteConfirmOpen = false" />
					<UButton color="error" size="lg" :label="$t('common.delete')" :loading="deleting" @click="confirmDeleteList" />
				</div>
			</template>
		</UModal>
	</div>
</template>