import type { ContentWarningsByTmdbResponse, ContentWarningsTvSeasonResponse } from "~/types/contentWarnings"
import type { MediaType } from "~/types/catalog"
import { topicSurfacesAsConcern } from "~/domain/content-warnings/consensus"
import { normalizeTriggerWarningPrefs } from "~/domain/user-document/triggerWarningPrefs"
import { toValue, type MaybeRefOrGetter } from "vue"

export function useContentWarningsForTitle(
	mediaId: MaybeRefOrGetter<string>,
	mediaType: MaybeRefOrGetter<MediaType>,
) {
	const mediaIdRef = computed(() => toValue(mediaId))
	const mediaTypeRef = computed(() => toValue(mediaType))
	const { triggerWarningPrefs } = useUserDocument()

	const topicIds = computed(() => normalizeTriggerWarningPrefs(triggerWarningPrefs.value).topicIds)

	const fetchKey = computed(
		() => `content-warnings-${mediaTypeRef.value}-${mediaIdRef.value}-${topicIds.value.join(",")}`,
	)

	const { data, status } = useFetch<ContentWarningsByTmdbResponse>(
		() => "/api/content-warnings/by-tmdb",
		{
			key: fetchKey,
			query: computed(() => ({
				media: mediaTypeRef.value,
				id: mediaIdRef.value,
				topics: topicIds.value.join(","),
			})),
			watch: [topicIds, mediaIdRef, mediaTypeRef],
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

	const canCheckTvSeasons = computed(
		() => mediaTypeRef.value === "tv" && showSection.value && topicIds.value.length > 0,
	)

	let warmInFlight: Promise<void> | null = null

	function warmTvEpisodeRatings() {
		if (!canCheckTvSeasons.value) return Promise.resolve()
		if (warmInFlight) return warmInFlight

		warmInFlight = $fetch<ContentWarningsTvSeasonResponse>("/api/content-warnings/tv-season", {
			query: {
				id: mediaIdRef.value,
				topics: topicIds.value.join(","),
				warm: "1",
			},
		})
			.then(() => undefined)
			.finally(() => {
				warmInFlight = null
			})

		return warmInFlight
	}

	return {
		data,
		status,
		topicIds,
		showSection,
		hasConcern,
		concernTopics,
		canCheckTvSeasons,
		warmTvEpisodeRatings,
	}
}