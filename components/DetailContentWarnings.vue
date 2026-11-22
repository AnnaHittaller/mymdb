<script setup lang="ts">
import { browsingModalUi } from "~/constants/browsingOverlayUi"
import { DTD_ATTRIBUTION_URL } from "~/constants/dtd"
import type { ContentWarningTopicRow, ContentWarningsByTmdbResponse } from "~/types/contentWarnings"
import type { MediaType } from "~/types/catalog"
import { topicSurfacesAsConcern } from "~/domain/content-warnings/consensus"
import { normalizeTriggerWarningPrefs } from "~/domain/user-document/triggerWarningPrefs"

const props = defineProps<{
	mediaId: string
	mediaType: MediaType
}>()

const { t, locale } = useI18n()
const { topicLabel: dtdTopicLabel, severityLevelLabel: dtdSeverityLevelLabel } = useDtdLabels()
const { triggerWarningPrefs } = useUserDocument()

function topicLabel(row: ContentWarningTopicRow) {
	void locale.value
	return dtdTopicLabel(row.topicId, row.topicName)
}

const topicIds = computed(() => normalizeTriggerWarningPrefs(triggerWarningPrefs.value).topicIds)

const { data, status } = useFetch<ContentWarningsByTmdbResponse>(
	() => "/api/content-warnings/by-tmdb",
	{
		key: computed(
			() => `content-warnings-${props.mediaType}-${props.mediaId}-${topicIds.value.join(",")}`,
		),
		query: computed(() => ({
			media: props.mediaType,
			id: props.mediaId,
			topics: topicIds.value.join(","),
		})),
		watch: [topicIds, () => props.mediaId, () => props.mediaType],
	},
)

const showSection = computed(() => {
	if (!topicIds.value.length) return false
	if (status.value === "pending") return false
	return data.value?.foundInDtd === true
})

const hasConcern = computed(() => (data.value?.yesCount ?? 0) > 0)

const concernTopics = computed(() =>
	(data.value?.topics ?? []).filter((row) =>
		topicSurfacesAsConcern(row.consensus, row.yesSum, row.noSum),
	),
)

const modalOpen = ref(false)

const contentWarningsModalUi = {
	...browsingModalUi,
	title: "pe-10 text-xl font-semibold text-fg-default sm:pe-12",
}

function consensusLabel(row: ContentWarningTopicRow) {
	if (row.consensus === "insufficient" && row.yesSum > 0 && row.yesSum > row.noSum) {
		return t("contentWarnings.consensusInsufficientEarlyYes", {
			yes: row.yesSum,
			no: row.noSum,
		})
	}
	switch (row.consensus) {
		case "yes":
			return t("contentWarnings.consensusYes")
		case "no":
			return t("contentWarnings.consensusNo")
		case "unclear":
			return t("contentWarnings.consensusUnclear")
		default:
			return t("contentWarnings.consensusInsufficient")
	}
}

function localizedSeverityBreakdown(breakdown: string): string {
	void locale.value
	return breakdown
		.split(" · ")
		.map((part) => {
			const match = /^(.+?)\s+(\d+)%$/.exec(part.trim())
			if (!match) return part
			const [, label, percent] = match
			return `${dtdSeverityLevelLabel(label ?? part)} ${percent}%`
		})
		.join(" · ")
}

function severityLine(row: ContentWarningTopicRow) {
	void locale.value
	if (row.verifiedSeverityLabel) {
		return t("contentWarnings.verifiedSeverity", {
			level: dtdSeverityLevelLabel(row.verifiedSeverityLabel),
		})
	}
	if (row.dominantSeverityLabel) {
		return t("contentWarnings.communitySeverity", {
			level: dtdSeverityLevelLabel(row.dominantSeverityLabel),
		})
	}
	if (row.severityBreakdown) {
		return localizedSeverityBreakdown(row.severityBreakdown)
	}
	return null
}
</script>

<template>
	<div v-if="showSection" class="mt-4 flex flex-col gap-2">
		<UButton
			type="button"
			size="lg"
			class="w-fit"
			:color="hasConcern ? 'warning' : 'neutral'"
			:variant="hasConcern ? 'subtle' : 'outline'"
			:icon="hasConcern ? 'i-heroicons-exclamation-triangle' : 'i-heroicons-shield-check'"
			@click="modalOpen = true">
			{{
				hasConcern
					? $t("contentWarnings.summaryWithCount", { count: concernTopics.length })
					: $t("contentWarnings.summaryAllClear")
			}}
		</UButton>
		<p class="text-sm text-fg-muted">
			<a
				:href="DTD_ATTRIBUTION_URL"
				target="_blank"
				rel="noopener noreferrer"
				class="text-fg-muted hover:text-fg-default hover:underline">
				{{ $t("contentWarnings.attribution") }}
			</a>
		</p>

		<UModal
			v-model:open="modalOpen"
			:title="hasConcern ? $t('contentWarnings.modalTitleAlert') : $t('contentWarnings.modalTitleClear')"
			:ui="contentWarningsModalUi"
			scrollable>
			<template #body>
				<p v-if="!hasConcern" class="text-base text-fg-muted">
					{{ $t("contentWarnings.modalAllClearBody") }}
				</p>
				<ul v-else class="space-y-4">
					<li
						v-for="row in concernTopics"
						:key="row.topicId"
						class="space-y-1 border-b border-border-default pb-3 last:border-0">
						<p class="font-medium text-fg-default">{{ topicLabel(row) }}</p>
						<p class="text-sm text-fg-muted">{{ consensusLabel(row) }}</p>
						<p v-if="severityLine(row)" class="text-sm text-fg-muted">{{ severityLine(row) }}</p>
					</li>
				</ul>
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
	</div>
</template>