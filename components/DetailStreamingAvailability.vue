<script setup lang="ts">
import { PROVIDER_LOGO_IMAGE_URL } from "~/constants/movie"
import type { MediaType } from "~/types/catalog"

const props = defineProps<{
	mediaId: string
	mediaType: MediaType
}>()

const { catalogPrefs } = useUserDocument()
const { matches, showMatches } = useTitleWatchAvailability(
	() => props.mediaType,
	() => props.mediaId,
	() => catalogPrefs.value,
)

const badgeClass =
	"inline-flex size-[1.875rem] shrink-0 items-center justify-center overflow-hidden rounded-md border border-border-default bg-surface-inset md:size-9"
</script>

<template>
	<div v-if="showMatches" class="flex shrink-0 flex-wrap justify-end gap-2">
		<MovieCardIconTooltip
			v-for="provider in matches"
			:key="provider.provider_id"
			:text="provider.provider_name">
			<span :class="badgeClass">
				<img
					v-if="provider.logo_path"
					:src="`${PROVIDER_LOGO_IMAGE_URL}${provider.logo_path}`"
					alt=""
					width="36"
					height="36"
					loading="lazy"
					decoding="async"
					class="size-full object-cover">
				<span v-else class="max-w-full truncate px-1 text-xs font-medium leading-none">
					{{ provider.provider_name }}
				</span>
			</span>
		</MovieCardIconTooltip>
	</div>
</template>