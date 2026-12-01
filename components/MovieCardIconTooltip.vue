<script setup lang="ts">
const props = defineProps<{
	text: string;
	wrapperClass?: string;
}>();

const tooltipUi = {
	content: "px-2 py-1 text-sm font-normal",
};
</script>

<template>
	<UTooltip :text="text" :delay-duration="400" :ui="tooltipUi">
		<span class="inline-flex" :class="props.wrapperClass">
			<slot />
		</span>
	</UTooltip>
</template>