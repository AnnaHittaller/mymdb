<script setup lang="ts">
import type { ContentWarningEpisodeHit } from "~/types/contentWarnings"

const props = defineProps<{
	hit: ContentWarningEpisodeHit
	topicLabel: string
}>()

const open = ref(false)

const accordionTransitionClass =
	"grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none motion-reduce:duration-0"

const hasDetail = computed(
	() =>
		Boolean(
			props.hit.triggerDescription?.trim()
				|| props.hit.cueDescription?.trim()
				|| props.hit.timestampLabel,
		),
)

function toggle() {
	if (!hasDetail.value) return
	open.value = !open.value
}
</script>

<template>
	<div class="border-b border-border-default pb-2 last:border-0">
		<button
			type="button"
			class="flex w-full items-center gap-2 py-2 text-start"
			:class="hasDetail ? 'cursor-pointer' : 'cursor-default'"
			:aria-expanded="hasDetail ? open : undefined"
			@click="toggle">
			<span class="min-w-0 flex-1 font-medium text-fg-default">
				{{ topicLabel }}
			</span>
			<UIcon
				v-if="hasDetail"
				name="i-heroicons-chevron-down-20-solid"
				class="size-5 shrink-0 text-fg-muted transition-transform duration-300 ease-out motion-reduce:transition-none"
				:class="open ? '-rotate-180' : 'rotate-0'"
				aria-hidden="true" />
		</button>
		<div
			v-if="hasDetail"
			:class="[
				accordionTransitionClass,
				open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
			]">
			<div class="min-h-0 overflow-hidden">
				<div class="space-y-1 pb-2 ps-0 text-sm text-fg-muted">
					<p v-if="hit.triggerDescription">{{ hit.triggerDescription }}</p>
					<p v-if="hit.cueDescription">
						{{ $t("contentWarnings.seasonCue", { text: hit.cueDescription }) }}
					</p>
					<p v-if="hit.timestampLabel">
						{{ $t("contentWarnings.seasonTimestamp", { time: hit.timestampLabel }) }}
					</p>
				</div>
			</div>
		</div>
	</div>
</template>