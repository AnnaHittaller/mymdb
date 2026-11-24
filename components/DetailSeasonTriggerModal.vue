<script setup lang="ts">
import { browsingModalUi } from "~/constants/browsingOverlayUi"
import { DTD_ATTRIBUTION_URL } from "~/constants/dtd"
import type { ContentWarningEpisodeHit, ContentWarningsTvSeasonResponse } from "~/types/contentWarnings"

const props = defineProps<{
	open: boolean
	seasonNumber: number
	payload: ContentWarningsTvSeasonResponse | null
	pending: boolean
}>()

const emit = defineEmits<{
	"update:open": [value: boolean]
}>()

const { t, locale, d } = useI18n()
const { topicLabel: dtdTopicLabel } = useDtdLabels()

const modalOpen = computed({
	get: () => props.open,
	set: (value) => emit("update:open", value),
})

const contentWarningsModalUi = {
	...browsingModalUi,
	title: "pe-10 text-xl font-semibold text-fg-default sm:pe-12",
}

/** Section headings use the user accent (`text-primary`) and the shared Heading bar. */
const modalSectionHeadingClass = "!pb-0 [&_h2]:text-lg [&_h2]:text-primary"

const hasEpisodeHits = computed(() => (props.payload?.episodes.length ?? 0) > 0)
const hasOtherHits = computed(
	() =>
		(props.payload?.seasonUnspecified.length ?? 0) > 0 ||
		(props.payload?.seriesUnspecified.length ?? 0) > 0,
)
const hasAnyHit = computed(() => hasEpisodeHits.value || hasOtherHits.value)

function labelForTopic(topicId: number, english: string) {
	void locale.value
	return dtdTopicLabel(topicId, english)
}

function hitTopicLabel(hit: ContentWarningEpisodeHit) {
	return labelForTopic(hit.topicId, hit.topicName)
}

function formatAsOf(iso: string | undefined): string | null {
	if (!iso) return null
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return null
	return d(date, { dateStyle: "medium", timeStyle: "short" })
}
</script>

<template>
	<UModal
		v-model:open="modalOpen"
		:title="$t('contentWarnings.seasonModalTitle', { season: seasonNumber })"
		:ui="contentWarningsModalUi"
		scrollable>
		<template #body>
			<p v-if="pending" class="text-base text-fg-muted">
				{{ $t("contentWarnings.seasonCheckLoading") }}
			</p>
			<p v-else-if="!hasAnyHit" class="text-base text-fg-muted">
				{{ $t("contentWarnings.seasonModalEmpty") }}
			</p>
			<div v-else class="space-y-6">
				<section v-if="hasEpisodeHits" class="space-y-4">
					<Heading
						flush
						tier="section"
						:class="modalSectionHeadingClass">
						{{ $t("contentWarnings.seasonModalEpisodesHeading") }}
					</Heading>
					<ul class="space-y-4">
						<li
							v-for="row in payload?.episodes ?? []"
							:key="row.episodeNumber"
							class="space-y-1">
							<p class="font-medium text-fg-default">
								{{ $t("detail.episodeShort", { number: row.episodeNumber }) }}
							</p>
							<ul class="ps-0">
								<li v-for="hit in row.hits" :key="hit.ratingId">
									<DetailSeasonTriggerHitRow
										:hit="hit"
										:topic-label="hitTopicLabel(hit)" />
								</li>
							</ul>
						</li>
					</ul>
				</section>

				<section
					v-if="(payload?.seasonUnspecified.length ?? 0) > 0"
					class="space-y-2">
					<Heading
						flush
						tier="section"
						:class="modalSectionHeadingClass">
						{{ $t("contentWarnings.seasonModalUnspecifiedEpisode") }}
					</Heading>
					<ul>
						<li v-for="hit in payload?.seasonUnspecified ?? []" :key="hit.ratingId">
							<DetailSeasonTriggerHitRow
								:hit="hit"
								:topic-label="hitTopicLabel(hit)" />
						</li>
					</ul>
				</section>

				<section
					v-if="(payload?.seriesUnspecified.length ?? 0) > 0"
					class="space-y-2">
					<Heading
						flush
						tier="section"
						:class="modalSectionHeadingClass">
						{{ $t("contentWarnings.seasonModalUnspecifiedSeries") }}
					</Heading>
					<ul>
						<li v-for="hit in payload?.seriesUnspecified ?? []" :key="hit.ratingId">
							<DetailSeasonTriggerHitRow
								:hit="hit"
								:topic-label="hitTopicLabel(hit)" />
						</li>
					</ul>
				</section>
			</div>

			<p
				v-if="!pending && payload"
				class="mt-6 text-sm text-fg-muted">
				{{ $t("contentWarnings.seasonCoverageNote") }}
			</p>
			<p
				v-if="!pending && payload && formatAsOf(payload.asOf)"
				class="mt-2 text-sm text-fg-muted">
				{{
					$t("contentWarnings.dataAsOf", {
						date: formatAsOf(payload.asOf),
						days: payload.cacheMaxAgeDays,
					})
				}}
			</p>
		</template>
		<template #footer>
			<p class="w-full text-center text-sm text-fg-muted">
				<a
					:href="DTD_ATTRIBUTION_URL"
					target="_blank"
					rel="noopener noreferrer"
					class="text-fg-muted hover:text-fg-default hover:underline">
					{{ $t("contentWarnings.attribution") }}
				</a>
			</p>
		</template>
	</UModal>
</template>