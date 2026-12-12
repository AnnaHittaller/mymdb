<script setup lang="ts">
import {
	browsingModalUi,
	browsingOverlayScrollPanelClass,
} from "~/constants/browsingOverlayUi";
import { POSTER_SUGGESTION_IMAGE_URL, PROFILE_IMAGE_URL } from "~/constants/movie";
import type { DetailCastMember } from "~/types/detailCast";
import type {
	PersonFilmographyCredit,
	PersonFilmographyResponse,
} from "~/types/personFilmography";
import { encodeWithCastParam } from "~/utils/browseQuery";
import { catalogMediaIcon } from "~/utils/catalogMediaDisplay";

const open = defineModel<boolean>("open", { default: false });

const props = defineProps<{
	member: DetailCastMember | null;
}>();

const appConfig = useAppConfig();
const { t, locale } = useI18n();
const toast = useToast();
const { isOffline } = useOfflineReady();

const credits = ref<PersonFilmographyCredit[]>([]);
const loading = ref(false);
const loadError = ref(false);
const sessionCache = new Map<string, PersonFilmographyCredit[]>();

let loadGeneration = 0;
let abortController: AbortController | null = null;

function cacheKey(personId: number) {
	return `${locale.value}:${personId}`;
}

const headerSubtitle = computed(() => {
	if (loading.value) return t("detail.filmographyLoading");
	if (loadError.value) return t("detail.filmographyError");
	if (!loading.value && credits.value.length > 0) {
		return t("detail.filmographyCount", { count: credits.value.length });
	}
	return undefined;
});

const browseTo = computed(() => {
	if (!props.member) return null;
	return {
		path: "/browse",
		query: {
			with_cast: encodeWithCastParam([
				{ id: props.member.id, name: props.member.name },
			]),
		},
	};
});

function creditRoute(credit: PersonFilmographyCredit) {
	return credit.mediaType === "tv" ? `/show/${credit.id}` : `/movie/${credit.id}`;
}

function yearLabel(year: number | null) {
	return year == null ? "" : String(year);
}

function closeModal() {
	open.value = false;
}

function resetState() {
	loadGeneration += 1;
	abortController?.abort();
	abortController = null;
	loading.value = false;
	loadError.value = false;
	credits.value = [];
}

async function loadFilmography(member: DetailCastMember) {
	const key = cacheKey(member.id);
	const cached = sessionCache.get(key);
	if (cached) {
		credits.value = cached;
		loadError.value = false;
		return;
	}

	if (isOffline.value) {
		toast.add({
			title: t("detail.filmographyOfflineTitle"),
			description: t("detail.filmographyOfflineDescription"),
			color: "neutral",
		});
		loadError.value = true;
		return;
	}

	const generation = loadGeneration;
	abortController?.abort();
	abortController = new AbortController();
	loading.value = true;
	loadError.value = false;
	credits.value = [];

	try {
		const response = await $fetch<PersonFilmographyResponse>(
			`/api/movies/person/${member.id}/credits`,
			{
				query: { language: locale.value },
				signal: abortController.signal,
			},
		);
		if (generation !== loadGeneration) return;
		credits.value = response.credits;
		sessionCache.set(key, response.credits);
	} catch (error) {
		if (generation !== loadGeneration) return;
		if (error instanceof Error && error.name === "AbortError") return;
		loadError.value = true;
	} finally {
		if (generation === loadGeneration) loading.value = false;
	}
}

watch(
	() => [open.value, props.member?.id, locale.value] as const,
	([isOpen, memberId]) => {
		if (!isOpen || memberId == null) {
			resetState();
			return;
		}
		const member = props.member;
		if (!member || member.id !== memberId) return;
		void loadFilmography(member);
	},
);
</script>

<template>
	<UModal
		v-model:open="open"
		:ui="{
			...browsingModalUi,
			content: 'w-[calc(100vw-2rem)] max-w-lg sm:max-w-xl',
		}">
		<template #header="{ close }">
			<div v-if="member" class="flex min-w-0 flex-1 items-center gap-3">
				<div
					class="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-elevated">
					<img
						v-if="member.profilePath"
						:src="`${PROFILE_IMAGE_URL}${member.profilePath}`"
						:alt="member.name"
						width="185"
						height="278"
						class="size-full object-cover">
					<UIcon
						v-else
						name="i-heroicons-user"
						class="size-6 text-fg-muted"
						aria-hidden="true" />
				</div>
				<div class="min-w-0">
					<p :class="browsingModalUi.title">
						{{ t("detail.filmography", { name: member.name }) }}
					</p>
					<p
						v-if="headerSubtitle"
						:class="browsingModalUi.description">
						{{ headerSubtitle }}
					</p>
				</div>
			</div>
			<UButton
				color="neutral"
				variant="ghost"
				:icon="appConfig.ui.icons.close"
				:aria-label="t('common.close')"
				data-slot="close"
				@click="close" />
		</template>
		<template #body>
			<div v-if="member" class="flex min-w-0 flex-col">
				<div
					v-if="loading"
					class="flex items-center justify-center py-12 text-base text-fg-muted"
					role="status">
					{{ $t("detail.filmographyLoading") }}
				</div>
				<div v-else-if="loadError" class="flex flex-col items-start gap-3 py-6">
					<p class="text-base text-fg-muted">{{ $t("detail.filmographyError") }}</p>
					<UButton
						variant="outline"
						size="sm"
						:label="$t('common.tryAgain')"
						@click="member && loadFilmography(member)" />
				</div>
				<p
					v-else-if="credits.length === 0"
					class="py-6 text-base text-fg-muted">
					{{ $t("detail.filmographyEmpty") }}
				</p>
				<ul
					v-else
					:class="[
						browsingOverlayScrollPanelClass,
						'max-h-[min(70dvh,32rem)] list-none space-y-1 pr-1',
					]">
					<li v-for="credit in credits" :key="`${credit.mediaType}-${credit.id}`">
						<NuxtLink
							:to="creditRoute(credit)"
							class="flex min-w-0 gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-surface-inset"
							@click="closeModal">
							<div
								class="flex aspect-2/3 w-16 shrink-0 items-center justify-center overflow-hidden rounded bg-surface-poster">
								<img
									v-if="credit.posterPath"
									:src="`${POSTER_SUGGESTION_IMAGE_URL}${credit.posterPath}`"
									alt=""
									width="154"
									height="231"
									loading="lazy"
									decoding="async"
									class="size-full object-cover">
								<UIcon
									v-else
									:name="catalogMediaIcon(credit.mediaType)"
									class="size-6 text-fg-muted opacity-60"
									aria-hidden="true" />
							</div>
							<div class="min-w-0 flex-1 py-0.5">
								<CatalogMediaBadge
									chip
									class="mb-1"
									:media-type="credit.mediaType" />
								<p
									class="line-clamp-2 text-base font-medium leading-snug text-fg-default">
									{{ credit.title }}
								</p>
								<p class="mt-0.5 text-sm leading-snug text-fg-muted">
									<template v-if="yearLabel(credit.year)">
										<span class="tabular-nums">{{ yearLabel(credit.year) }}</span>
										<span v-if="credit.character"> · </span>
									</template>
									<span v-if="credit.character">
										{{ $t("detail.castAs", { character: credit.character }) }}
									</span>
								</p>
							</div>
						</NuxtLink>
					</li>
				</ul>
			</div>
		</template>
		<template #footer>
			<div class="flex w-full flex-wrap justify-end gap-2">
				<UButton
					v-if="browseTo"
					variant="outline"
					size="lg"
					:label="$t('detail.filmographyBrowse')"
					:to="browseTo"
					@click="closeModal" />
				<UButton
					variant="outline"
					size="lg"
					:label="$t('common.close')"
					@click="closeModal" />
			</div>
		</template>
	</UModal>
</template>