<script setup lang="ts">
const user = useCurrentUser();
const ready = useAfterHydration();

/** Match prior toolbar profile `UAvatar` sizing. */
const toolbarIconClass = "size-10 shrink-0";
</script>

<template>
	<div class="w-full px-4 pt-4 pb-6 sm:pt-2 sm:pb-3">
		<div class="flex w-full flex-row items-center justify-between gap-2 max-sm:min-h-10 sm:hidden">
			<Logo class="m-0 shrink-0 [&_a]:justify-start" />
			<NuxtLink
				v-if="ready && user"
				to="/profile"
				:class="[toolbarIconClass, 'group rounded-full']"
				:aria-label="$t('nav.profile')">
				<UAvatar
					:alt="user.displayName ?? $t('profile.title')"
					:ui="{
						root: `${toolbarIconClass} border border-primary bg-surface-inset transition-colors group-hover:bg-primary/10`,
						fallback: 'font-semibold text-primary',
					}"
				/>
			</NuxtLink>
		</div>
	</div>
</template>
