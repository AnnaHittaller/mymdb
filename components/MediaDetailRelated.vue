<script setup lang="ts">
import type { MediaType, RelatedCard } from "~/types/catalog";
import { defaultMediaType } from "~/utils/catalogKey";

const props = defineProps<{
	items: RelatedCard[];
	pending: boolean;
	fallbackMediaType: MediaType;
}>();

const showSection = computed(() => props.pending || props.items.length > 0);

function itemMediaType(item: RelatedCard): MediaType {
	return defaultMediaType(item.mediaType ?? props.fallbackMediaType);
}
</script>

<template>
	<div v-if="showSection" class="flex min-w-0 flex-col gap-3">
		<Heading flush tier="section">{{ $t("detail.youMayAlsoLike") }}</Heading>
		<div v-if="pending" class="movie-grid" aria-busy="true">
			<USkeleton
				v-for="n in 6"
				:key="n"
				class="aspect-[2/3] w-full rounded-[12px]" />
		</div>
		<div v-else class="movie-grid">
			<MovieCard
				v-for="item in items"
				:key="`${itemMediaType(item)}-${item.id}`"
				:movie="item"
				:media-type="itemMediaType(item)"
				show-media-type />
		</div>
	</div>
</template>
