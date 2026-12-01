import type { MaybeRefOrGetter } from "vue"
import { toValue } from "vue"
import { normalizeCatalogPrefs, type CatalogPrefs } from "~/domain/user-document/catalogPrefs"
import type { MediaType } from "~/types/catalog"

export type TitleWatchAvailabilityResponse = {
	region: string
	available: boolean
	hasRegionData: boolean
	matches: {
		provider_id: number
		provider_name: string
		logo_path: string | null
	}[]
}

export function useTitleWatchAvailability(
	mediaType: MaybeRefOrGetter<MediaType>,
	mediaId: MaybeRefOrGetter<string>,
	catalogPrefs: MaybeRefOrGetter<CatalogPrefs | null | undefined>,
) {
	const requestQuery = computed(() => {
		const prefs = normalizeCatalogPrefs(toValue(catalogPrefs))
		const media = toValue(mediaType)
		const id = toValue(mediaId)
		if (!prefs.region || !prefs.watchProviderIds.length || !/^\d+$/.test(id)) {
			return null
		}
		return {
			media,
			id,
			region: prefs.region,
			providers: prefs.watchProviderIds.join(","),
		}
	})

	const data = ref<TitleWatchAvailabilityResponse | null>(null)
	const pending = ref(false)
	const error = ref<unknown>(null)

	watch(
		requestQuery,
		async (query) => {
			if (!query) {
				data.value = null
				pending.value = false
				error.value = null
				return
			}
			pending.value = true
			error.value = null
			try {
				data.value = await $fetch<TitleWatchAvailabilityResponse>(
					"/api/catalog/title-watch-availability",
					{ query },
				)
			} catch (cause) {
				data.value = null
				error.value = cause
			} finally {
				pending.value = false
			}
		},
		{ immediate: true },
	)

	const matches = computed(() => data.value?.matches ?? [])
	const showMatches = computed(
		() => !pending.value && !error.value && (data.value?.available ?? false) && matches.value.length > 0,
	)

	return {
		matches,
		showMatches,
	}
}