<script setup lang="ts">
import { sharedMembersInDisplayOrder } from "~/domain/collab/pointers";
import type { CollaborativeListView } from "~/types/collab";

const props = withDefaults(
	defineProps<{
		view?: CollaborativeListView | null;
		size?: "xs" | "sm" | "md" | "lg";
		showBadge?: boolean;
	}>(),
	{
		view: null,
		size: "xs",
		showBadge: true,
	},
);

const members = computed(() => (props.view ? sharedMembersInDisplayOrder(props.view) : []));
const visible = computed(() => props.showBadge || members.value.length > 0);
const avatarUi = computed(() => ({
	root: "border border-border-default bg-surface-inset",
	fallback:
		props.size === "lg" || props.size === "md"
			? "text-sm font-semibold text-primary"
			: "text-xs font-semibold text-primary",
}));
const groupUi = computed(() => ({
	base: props.size === "xs" ? "ring-surface-overlay" : "ring-surface-page",
}));
</script>

<template>
	<div v-if="visible" class="flex shrink-0 flex-nowrap items-center gap-2">
		<UBadge
			v-if="showBadge"
			variant="outline"
			color="neutral"
			size="md"
			class="shrink-0 border-primary/40 px-2 py-0.5 text-sm font-medium text-fg-default">
			{{ $t("lists.collaborativeBadge") }}
		</UBadge>
		<UAvatarGroup
			v-if="members.length"
			:max="6"
			:size="size"
			:ui="groupUi"
			:aria-label="$t('lists.collaborativeMembersAria')">
			<UAvatar
				v-for="member in members"
				:key="member.uid"
				:alt="member.displayName"
				:ui="avatarUi" />
		</UAvatarGroup>
	</div>
</template>
