<script setup lang="ts">
import type { CatalogUpdate } from "~/domain/user-document/createUserDocument";
import type { MediaType } from "~/types/catalog";
import { POSTER_IMAGE_URL } from "~/constants/movie";
import { catalogKey, defaultMediaType } from "~/utils/catalogKey";
import { catalogDetailPath } from "~/utils/catalogPath";
import { formatMovieRating } from "~/utils/formatMovieRating";
import { togglePayloadFromCatalog } from "~/utils/catalogMoviePayload";
import { localizeTmdbGenreNames } from "~/domain/locale/tmdbGenreLabels";
import {
	formatCatalogYearLabel,
	type CatalogYearInput,
} from "~/utils/formatCatalogYearLabel";

type MovieCardMovie = {
	id: number | string;
	mediaType?: MediaType;
	title: string;
	poster?: string | null;
	poster_path?: string | null;
	rating?: number;
	vote_average?: number;
	genres?: string[] | { name: string }[];
	releaseYear?: number | null;
	releaseDate?: string | null;
	release_date?: string | null;
	first_air_date?: string | null;
	lastAirYear?: number | null;
	last_air_date?: string | null;
	status?: string | null;
};

function genreNamesFrom(movie: MovieCardMovie): string[] {
	const genres = movie.genres;
	if (!genres?.length) return [];
	if (typeof genres[0] === "string") return genres as string[];
	if (typeof genres[0] === "object" && genres[0] && "name" in genres[0]) {
		return (genres as { name: string }[]).map((genre) => genre.name);
	}
	return [];
}

function mergedYearInput(
	movie: MovieCardMovie,
	mediaType: MediaType,
	summaryLoaded: boolean,
	summary: {
		releaseYear: number | null;
		lastAirYear: number | null;
		status: string | null;
	},
): CatalogYearInput {
	const releaseDate = movie.releaseDate ?? movie.release_date ?? movie.first_air_date;
	const releaseYear =
		movie.releaseYear ?? (summaryLoaded ? summary.releaseYear : undefined);
	const lastAirYear =
		movie.lastAirYear != null
			? movie.lastAirYear
			: summaryLoaded
				? summary.lastAirYear
				: null;
	const status =
		movie.status != null && movie.status !== ""
			? movie.status
			: summaryLoaded
				? summary.status
				: null;
	return {
		mediaType,
		releaseYear,
		releaseDate,
		lastAirDate: movie.last_air_date,
		lastAirYear,
		status,
	};
}

const props = withDefaults(
	defineProps<{
		movie: MovieCardMovie;
		mediaType?: MediaType;
		showMediaType?: boolean;
		listId?: string;
		editing?: boolean;
		highlighted?: boolean;
	}>(),
	{
		showMediaType: false,
		editing: false,
		highlighted: false,
		mediaType: undefined,
		listId: undefined,
	},
);

const emit = defineEmits<{
	"remove-from-list": [];
}>();

const { locale } = useI18n();

const user = useCurrentUser();
const { isOnAnyList, isInWatchNext, isSeen, setWatchNext, setSeen } = useUserDocument();
const { notifyListError } = useListCapToast();
const { shareCatalogTitle } = useCatalogShare();

const pickerOpen = ref(false);

const movieId = computed(() => String(props.movie.id));

const resolvedMediaType = computed((): MediaType =>
	defaultMediaType(props.mediaType ?? props.movie.mediaType),
);

const detailPath = computed(() => catalogDetailPath(movieId.value, resolvedMediaType.value));

const localizedPoster = ref<string | null>(null);
const posterPath = computed(
	() => localizedPoster.value || props.movie.poster || props.movie.poster_path || "",
);

const ratingLabel = computed(() =>
	formatMovieRating(props.movie.rating ?? props.movie.vote_average),
);

const localizedTitle = ref<string | null>(null);
const localizedGenres = ref<string[]>([]);
const summaryReleaseYear = ref<number | null | undefined>(undefined);
const summaryLastAirYear = ref<number | null | undefined>(undefined);
const summaryStatus = ref<string | null | undefined>(undefined);

const displayTitle = computed(() => localizedTitle.value ?? props.movie.title);

const yearLabel = computed(() => {
	const summaryLoaded = summaryReleaseYear.value !== undefined;
	return formatCatalogYearLabel(
		mergedYearInput(props.movie, resolvedMediaType.value, summaryLoaded, {
			releaseYear: summaryReleaseYear.value ?? null,
			lastAirYear: summaryLastAirYear.value ?? null,
			status: summaryStatus.value ?? null,
		}),
	);
});

const genreLabel = computed(() => {
	const names = localizedGenres.value.length
		? localizedGenres.value
		: genreNamesFrom(props.movie);
	if (!names.length) return "";
	return localizeTmdbGenreNames(names, locale.value).join(" · ");
});

let summaryRequest = 0;
watch(
	() => [movieId.value, resolvedMediaType.value, locale.value] as const,
	async ([id, mediaType, language]) => {
		const request = ++summaryRequest;
		localizedTitle.value = null;
		localizedGenres.value = [];
		localizedPoster.value = null;
		summaryReleaseYear.value = undefined;
		summaryLastAirYear.value = undefined;
		summaryStatus.value = undefined;
		if (!/^\d+$/.test(id)) {
			return;
		}
		try {
			const summaries = await $fetch<CatalogUpdate[]>("/api/catalog/summaries", {
				query: { entries: catalogKey(id, mediaType), language },
			});
			if (request !== summaryRequest) return;
			const summary = summaries[0];
			if (summary?.title) localizedTitle.value = summary.title;
			localizedGenres.value = summary?.genres ?? [];
			if (summary?.poster) localizedPoster.value = summary.poster;
			summaryReleaseYear.value = summary?.releaseYear ?? null;
			summaryLastAirYear.value = summary?.lastAirYear ?? null;
			summaryStatus.value = summary?.status ?? null;
		} catch {
			if (request !== summaryRequest) return;
			localizedGenres.value = [];
			summaryReleaseYear.value = null;
			summaryLastAirYear.value = null;
			summaryStatus.value = null;
		}
	},
	{ immediate: true },
);

const moviePayload = computed(() => {
	const genres = localizedGenres.value.length
		? localizedGenres.value
		: genreNamesFrom(props.movie);
	return togglePayloadFromCatalog(
		{
			id: props.movie.id,
			mediaType: props.movie.mediaType,
			title: displayTitle.value,
			poster: posterPath.value,
			poster_path: posterPath.value,
			rating: props.movie.rating,
			vote_average: props.movie.vote_average,
			genres: genres.length ? genres : undefined,
		},
		resolvedMediaType.value,
		genres.length ? genres : undefined,
	);
});

const onAnyList = computed(() => isOnAnyList(movieId.value, resolvedMediaType.value));
const inWatchNext = computed(() => isInWatchNext(movieId.value, resolvedMediaType.value));
const seen = computed(() => isSeen(movieId.value, resolvedMediaType.value));

const bookmarkClass = computed(() =>
	onAnyList.value
		? "text-primary hover:text-primary/75"
		: "text-fg-subtle hover:text-primary",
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
		id: movieId.value,
		mediaType: resolvedMediaType.value,
		title: displayTitle.value,
	});
}
</script>

<template>
	<article
		class="relative flex w-full flex-col gap-2 rounded-xl border border-border-default bg-surface-overlay p-3 backdrop-blur-md min-[220px]:max-[410px]:flex-row min-[220px]:max-[410px]:items-stretch min-[220px]:max-[410px]:gap-2 min-[220px]:max-[410px]:p-2"
		:class="highlighted ? 'ring-2 ring-primary' : undefined">
		<NuxtLink
			:to="detailPath"
			class="absolute inset-0 z-0 rounded-xl"
			:aria-label="displayTitle" />
		<div
			class="relative z-[1] block min-[220px]:max-[410px]:flex min-[220px]:max-[410px]:w-1/3 min-[220px]:max-[410px]:shrink-0 min-[220px]:max-[410px]:self-stretch pointer-events-none">
			<img
				v-if="posterPath"
				:src="`${POSTER_IMAGE_URL}${posterPath}`"
				alt=""
				width="342"
				height="513"
				loading="lazy"
				decoding="async"
				class="aspect-2/3 w-full rounded-lg object-cover min-[220px]:max-[410px]:aspect-auto min-[220px]:max-[410px]:h-full min-[220px]:max-[410px]:min-h-0 min-[220px]:max-[410px]:w-full">
			<CatalogMediaBadge v-if="showMediaType" overlay :media-type="resolvedMediaType" />
			<div
				class="absolute right-1.5 top-1.5 inline-flex items-center justify-center gap-0.5 rounded bg-surface-overlay/50 px-1.5 py-0.5 text-fg-default backdrop-blur-sm min-[220px]:max-[410px]:hidden">
				<UIcon name="i-heroicons-star-20-solid" class="block size-4 shrink-0 -translate-y-[2px] text-rating" />
				<span class="text-sm leading-none tabular-nums">{{ ratingLabel }}</span>
			</div>
		</div>
		<div
			class="pointer-events-none relative z-[1] flex min-w-0 flex-1 flex-col gap-2 min-[220px]:max-[410px]:min-h-0 min-[220px]:max-[410px]:gap-2.5">
			<div class="flex min-w-0 flex-col gap-0.5 min-[220px]:max-[410px]:gap-2.5">
				<div class="hidden shrink-0 min-[220px]:max-[410px]:block min-[220px]:max-[410px]:pt-1.5">
					<span class="inline-flex items-center gap-1 text-fg-default">
						<UIcon
							name="i-heroicons-star-20-solid"
							class="block size-5 shrink-0 -translate-y-[2px] text-rating"
							aria-hidden="true" />
						<span class="text-base leading-none tabular-nums">{{ ratingLabel }}</span>
					</span>
				</div>
				<p
					class="line-clamp-1 min-w-0 text-base font-medium leading-tight text-fg-default min-[220px]:max-[410px]:line-clamp-2 min-[220px]:max-[410px]:text-lg min-[220px]:max-[410px]:font-semibold min-[220px]:max-[410px]:leading-snug">
					{{ displayTitle }}
				</p>
				<p
					v-if="yearLabel"
					class="text-sm leading-tight tabular-nums text-fg-muted min-[220px]:max-[410px]:text-base min-[220px]:max-[410px]:leading-snug">
					{{ yearLabel }}
				</p>
				<p
					v-if="genreLabel"
					class="line-clamp-1 text-sm leading-tight text-fg-muted min-[220px]:max-[410px]:text-base min-[220px]:max-[410px]:leading-snug">
					{{ genreLabel }}
				</p>
			</div>
			<div
				v-if="user || !editing"
				class="pointer-events-auto relative z-10 flex h-8 max-h-8 min-h-8 w-full shrink-0 flex-nowrap items-center gap-3 transition-colors duration-200 min-[220px]:max-[410px]:mt-auto md:h-6 md:max-h-6 md:min-h-6">
			<template v-if="user && !editing">
				<MovieCardIconTooltip :text="$t('detail.saveToList')">
					<button
						type="button"
						class="flex h-8 cursor-pointer items-center leading-none transition-colors duration-200 md:h-6"
						:class="bookmarkClass"
						:aria-label="$t('detail.saveToList')"
						@click="pickerOpen = true">
						<IconAddToList class="size-7 md:size-6" />
					</button>
				</MovieCardIconTooltip>
				<MovieCardIconTooltip
					:text="inWatchNext ? $t('detail.removeWatchNext') : $t('detail.addWatchNext')">
					<button
						type="button"
						class="flex h-8 cursor-pointer items-center leading-none transition-colors duration-200 md:h-6"
						:class="watchNextClass"
						:aria-label="inWatchNext ? $t('detail.removeWatchNext') : $t('detail.addWatchNext')"
						@click="toggleWatchNext">
						<UIcon name="i-heroicons-play-circle" class="size-7 md:size-6" />
					</button>
				</MovieCardIconTooltip>
				<MovieCardIconTooltip
					:text="seen ? $t('detail.unmarkSeen') : $t('detail.markSeen')">
					<button
						type="button"
						class="flex h-8 cursor-pointer items-center leading-none transition-colors duration-200 md:h-6"
						:class="seenClass"
						:aria-label="seen ? $t('detail.unmarkSeen') : $t('detail.markSeen')"
						@click="toggleSeen">
						<UIcon name="i-heroicons-check-badge" class="size-7 md:size-6" />
					</button>
				</MovieCardIconTooltip>
			</template>
			<MovieCardIconTooltip v-if="!editing" wrapper-class="ml-auto" :text="$t('common.share')">
				<button
					type="button"
					class="ml-auto flex h-8 cursor-pointer items-center leading-none text-fg-subtle transition-colors duration-200 hover:text-primary md:h-6"
					:aria-label="$t('common.share')"
					@click="onShare">
					<UIcon name="i-heroicons-share" class="size-7 md:size-6" />
				</button>
			</MovieCardIconTooltip>
			<MovieCardIconTooltip
				v-if="editing && listId"
				wrapper-class="ml-auto"
				:text="$t('detail.removeFromList')">
				<button
					type="button"
					class="flex h-8 cursor-pointer items-center leading-none text-fg-subtle transition-colors duration-200 hover:text-primary md:h-6"
					:aria-label="$t('detail.removeFromList')"
					@click="emit('remove-from-list')">
					<UIcon name="i-heroicons-x-circle" class="size-7 md:size-6" />
				</button>
			</MovieCardIconTooltip>
			</div>
		</div>
		<ListPickerOverlay v-model:open="pickerOpen" :movie-payload="moviePayload" />
	</article>
</template>
