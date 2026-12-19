<script setup lang="ts">
import type { DetailCollection } from "~/types/detailCollection";

defineProps<{
	collection: DetailCollection;
	currentMovieId: string;
}>();

const { t } = useI18n();

const {
	scrollEl,
	canScrollLeft,
	canScrollRight,
	isGrabbing,
	scrollByDirection: scrollCollectionStrip,
} = useHorizontalScrollStrip();
</script>

<template>
	<section class="flex min-w-0 flex-col gap-3">
		<Heading flush tier="section" class="mb-4">
			{{ collection.name }}
		</Heading>
		<div class="relative min-w-0 pt-2">
			<div
				ref="scrollEl"
				role="region"
				:aria-label="t('detail.collectionScroll', { name: collection.name })"
				tabindex="0"
				class="flex gap-3 overflow-x-auto overflow-y-visible overscroll-x-contain px-1 py-2 scrollbar-none select-none touch-pan-x"
				:class="isGrabbing ? 'cursor-grabbing' : 'cursor-grab'">
				<div
					v-for="part in collection.parts"
					:key="part.id"
					class="w-[12.5rem] shrink-0">
					<MovieCard
						:movie="{
							id: part.id,
							title: part.title,
							poster_path: part.poster_path,
							vote_average: part.vote_average,
							release_date: part.release_date,
						}"
						media-type="movie"
						:highlighted="String(part.id) === currentMovieId" />
				</div>
			</div>
			<button
				v-if="canScrollLeft"
				type="button"
				class="group absolute inset-y-0 start-0 z-10 flex w-10 cursor-pointer items-center justify-start bg-gradient-to-r from-surface-page via-surface-page/80 to-transparent ps-0.5 transition-colors focus-visible:outline-3 focus-visible:outline-primary/25"
				:aria-label="$t('common.previous')"
				@click="scrollCollectionStrip('left')">
				<UIcon
					name="i-heroicons-chevron-left-20-solid"
					class="size-5 text-fg-muted transition-colors group-hover:text-fg-default" />
			</button>
			<button
				v-if="canScrollRight"
				type="button"
				class="group absolute inset-y-0 end-0 z-10 flex w-10 cursor-pointer items-center justify-end bg-gradient-to-l from-surface-page via-surface-page/80 to-transparent pe-0.5 transition-colors focus-visible:outline-3 focus-visible:outline-primary/25"
				:aria-label="$t('common.next')"
				@click="scrollCollectionStrip('right')">
				<UIcon
					name="i-heroicons-chevron-right-20-solid"
					class="size-5 text-fg-muted transition-colors group-hover:text-fg-default" />
			</button>
		</div>
	</section>
</template>
