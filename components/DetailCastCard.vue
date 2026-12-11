<script setup lang="ts">
import { PROFILE_IMAGE_URL } from "~/constants/movie";
import type { DetailCastMember } from "~/types/detailCast";

defineProps<{
	member: DetailCastMember;
}>();

const emit = defineEmits<{
	select: [];
}>();

const { t } = useI18n();

const nameTextClass =
	"w-full max-w-full text-sm font-medium leading-tight text-fg-default [overflow-wrap:anywhere]";
const characterTextClass =
	"w-full max-w-full mt-0.5 text-xs leading-snug text-fg-muted [overflow-wrap:anywhere]";
</script>

<template>
	<button
		type="button"
		class="flex w-28 max-w-full shrink-0 cursor-pointer flex-col items-center rounded-lg p-2.5 text-center transition-colors hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
		:aria-label="t('detail.viewFilmography', { name: member.name })"
		@click="emit('select')">
		<div
			class="flex size-[5.25rem] items-center justify-center overflow-hidden rounded-full bg-surface-elevated">
			<img
				v-if="member.profilePath"
				:src="`${PROFILE_IMAGE_URL}${member.profilePath}`"
				alt=""
				width="185"
				height="278"
				loading="lazy"
				decoding="async"
				class="size-full object-cover">
			<UIcon
				v-else
				name="i-heroicons-user"
				class="size-8 text-fg-muted"
				aria-hidden="true" />
		</div>
		<span class="mt-2 flex w-full flex-col items-center">
			<span :class="nameTextClass" class="block">
				{{ member.name }}
			</span>
			<span
				v-if="member.character"
				:class="characterTextClass"
				class="block">
				{{ t("detail.castAs", { character: member.character }) }}
			</span>
		</span>
	</button>
</template>
