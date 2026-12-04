<script setup lang="ts">
import { POSTER_SUGGESTION_IMAGE_URL } from "~/constants/movie";
import type { CatalogUpdate } from "~/domain/user-document/createUserDocument";
import { sharedItemsAsUserMovies } from "~/domain/collab/pointers";
import type { UserList } from "~/types/list";
import type { UserMovie } from "~/types/movie";
import { catalogKey, defaultMediaType } from "~/utils/catalogKey";

const props = defineProps<{
	title: string;
	to: string;
	movies: UserMovie[];
	listId?: string;
	list?: UserList;
}>();

const { t, locale } = useI18n();
const sharedListId = computed(() => (props.list?.kind === "shared" ? props.list.sharedListId : ""));
const { view: sharedView } = useSharedList(sharedListId);
const collaborative = computed(() => props.list?.kind === "shared");
const displayTitle = computed(() => sharedView.value?.name || props.title);
const displayMovies = computed(() => {
	if (collaborative.value) return sharedItemsAsUserMovies(sharedView.value?.items ?? []);
	return props.movies;
});
const sortListId = computed(() => (collaborative.value ? undefined : props.listId));

function joinedAtMillis(movie: UserMovie, listId: string): number {
	const membership = movie.memberships.find((m) => m.listId === listId);
	if (!membership) return 0;
	const joinedAt = membership.joinedAt;
	if (joinedAt instanceof Date) return joinedAt.getTime();
	return 0;
}

function timestampMillis(movie: UserMovie): number {
	const stamps = movie.memberships.map((m) => {
		const joinedAt = m.joinedAt;
		return joinedAt instanceof Date ? joinedAt.getTime() : 0;
	});
	if (stamps.length) return Math.max(...stamps);
	const legacy = movie.timestamp;
	return legacy instanceof Date ? legacy.getTime() : 0;
}

const sortedWithPoster = computed(() =>
	[...displayMovies.value]
		.sort((a, b) => {
			const listId = sortListId.value;
			const left = listId ? joinedAtMillis(b, listId) : timestampMillis(b);
			const right = listId ? joinedAtMillis(a, listId) : timestampMillis(a);
			return left - right;
		})
		.filter((movie) => movie.poster),
);

const previewPosters = computed(() => sortedWithPoster.value.slice(0, 4));

const localizedPosterByKey = ref<Record<string, string>>({});
let posterRequest = 0;
watch(
	() =>
		[
			locale.value,
			previewPosters.value.map((movie) => catalogKey(movie.id, movie.mediaType)).join(","),
		] as const,
	async ([language, entries]) => {
		const request = ++posterRequest;
		if (!entries) {
			localizedPosterByKey.value = {};
			return;
		}
		try {
			const summaries = await $fetch<CatalogUpdate[]>("/api/catalog/summaries", {
				query: { entries, language },
			});
			if (request !== posterRequest) return;
			const next: Record<string, string> = {};
			for (const summary of summaries) {
				if (!summary.poster) continue;
				next[catalogKey(summary.id, summary.mediaType)] = summary.poster;
			}
			localizedPosterByKey.value = next;
		} catch {
			if (request !== posterRequest) return;
		}
	},
	{ immediate: true },
);

function previewPosterPath(movie: UserMovie) {
	return localizedPosterByKey.value[catalogKey(movie.id, movie.mediaType)] || movie.poster;
}

const countLabel = computed(() => {
	const n = displayMovies.value.length;
	return n === 1 ? t("lists.titleCountOne") : t("lists.titleCount", { count: n });
});

const isEmpty = computed(() => displayMovies.value.length === 0);

const arrowButtonUi = {
	base: "size-8",
	leadingIcon: "size-4",
};
</script>

<template>
	<!-- Width is this card, not the viewport. Under 420px the posters stack above the title. -->
	<div class="@container h-full w-full min-w-0">
		<NuxtLink
			:to="to"
			class="group flex h-full w-full flex-wrap gap-3 rounded-xl border border-border-default bg-surface-overlay/70 p-2 backdrop-blur-md transition-colors hover:border-primary @min-[420px]:flex-nowrap @min-[420px]:items-center @min-[420px]:gap-4">
			<div class="w-full min-w-0 @min-[420px]:w-auto @min-[420px]:shrink-0">
				<div
					v-if="isEmpty"
					class="grid w-full grid-cols-4 @min-[420px]:flex @min-[420px]:w-auto"
					aria-hidden="true">
					<div
						class="flex aspect-2/3 min-w-0 items-center justify-center overflow-hidden rounded bg-surface-poster @min-[420px]:w-14 @min-[420px]:shrink-0 @min-[420px]:lg:w-16">
						<UIcon name="i-heroicons-film-20-solid" class="size-8 text-fg-muted opacity-60 md:size-10" />
					</div>
				</div>
				<div
					v-else
					class="grid w-full grid-cols-4 gap-1 @min-[420px]:flex @min-[420px]:w-auto @min-[420px]:gap-1">
					<div
						v-for="movie in previewPosters"
						:key="`${defaultMediaType(movie.mediaType)}-${movie.id}`"
						class="relative aspect-2/3 min-w-0 overflow-hidden rounded bg-surface-poster @min-[420px]:w-14 @min-[420px]:shrink-0 @min-[420px]:lg:w-16">
						<img
							:src="`${POSTER_SUGGESTION_IMAGE_URL}${previewPosterPath(movie)}`"
							:alt="''"
							width="154"
							height="231"
							loading="lazy"
							decoding="async"
							class="size-full object-cover">
					</div>
				</div>
			</div>

			<!-- Side-by-side: title + subline stacked, arrow vertically centered -->
			<div
				class="hidden min-h-0 min-w-0 flex-1 items-center gap-2 @min-[420px]:flex">
				<div class="min-w-0 flex flex-1 flex-col justify-center gap-0.5">
					<div class="flex min-w-0 items-center gap-2">
						<p class="min-w-0 truncate text-lg font-semibold leading-snug text-fg-default">
							{{ displayTitle }}
							<span v-if="collaborative" class="ml-2 font-normal text-primary">
								[{{ $t("lists.collaborativeBadge") }}]
							</span>
						</p>
					</div>
					<div class="flex min-w-0 items-center gap-2">
						<p class="text-base text-fg-muted">{{ countLabel }}</p>
						<SharedListChrome
							v-if="collaborative"
							:view="sharedView"
							size="sm"
							:show-badge="false" />
					</div>
				</div>
				<UButton
					variant="iconbutton"
					color="custom"
					size="icon"
					square
					icon="i-heroicons-arrow-right-20-solid"
					tabindex="-1"
					aria-hidden="true"
					class="pointer-events-none shrink-0 group-hover:border-primary group-hover:text-primary"
					:ui="arrowButtonUi" />
			</div>

			<!-- Wrapped: text stack + arrow top-aligned with title -->
			<div class="flex w-full items-start gap-2 @min-[420px]:hidden">
				<div class="min-w-0 flex flex-1 flex-col gap-0.5">
					<div class="flex min-w-0 items-center gap-2">
						<p class="min-w-0 truncate text-lg font-semibold leading-snug text-fg-default">
							{{ displayTitle }}
							<span v-if="collaborative" class="ml-2 font-normal text-primary">
								[{{ $t("lists.collaborativeBadge") }}]
							</span>
						</p>
					</div>
					<div class="flex min-w-0 items-center gap-2">
						<p class="text-base text-fg-muted">{{ countLabel }}</p>
						<SharedListChrome
							v-if="collaborative"
							:view="sharedView"
							size="sm"
							:show-badge="false" />
					</div>
				</div>
				<UButton
					variant="iconbutton"
					color="custom"
					size="icon"
					square
					icon="i-heroicons-arrow-right-20-solid"
					tabindex="-1"
					aria-hidden="true"
					class="pointer-events-none shrink-0 group-hover:border-primary group-hover:text-primary"
					:ui="arrowButtonUi" />
			</div>
		</NuxtLink>
	</div>
</template>
