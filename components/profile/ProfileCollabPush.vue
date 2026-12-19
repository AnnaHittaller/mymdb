<script setup lang="ts">
const {
	enabled,
	busy,
	permission,
	deviceRegistered,
	iosHint,
	enableAccount,
	disableAccount,
	enableDevice,
	disableDevice,
} = useCollabPush();

async function onToggle(next: boolean) {
	if (next) await enableAccount();
	else await disableAccount();
}
</script>

<template>
	<div class="space-y-4">
		<p class="text-lg text-fg-muted">{{ $t("profile.notificationsHint") }}</p>
		<USwitch
			:model-value="enabled"
			:loading="busy"
			:label="$t('profile.notifications')"
			@update:model-value="onToggle" />
		<p v-if="iosHint" class="text-sm text-fg-muted">{{ $t("profile.notificationsIosHint") }}</p>
		<p v-if="permission === 'denied'" class="text-sm text-fg-muted">
			{{ $t("profile.notificationsDenied") }}
		</p>
		<div v-else-if="enabled" class="flex flex-wrap gap-3">
			<UButton
				v-if="!deviceRegistered"
				variant="outline"
				size="lg"
				:loading="busy"
				:label="$t('profile.notificationsEnable')"
				@click="enableDevice()" />
			<UButton
				v-else
				variant="outline"
				color="neutral"
				size="lg"
				:loading="busy"
				:label="$t('profile.notificationsDisableDevice')"
				@click="disableDevice()" />
		</div>
		<NuxtLink to="/legal#privacy" class="text-sm text-primary hover:underline">
			{{ $t("profile.notificationsLegal") }}
		</NuxtLink>
		<NuxtLink to="/profile/push-debug" class="block text-sm text-fg-muted hover:underline">
			Push debug
		</NuxtLink>
	</div>
</template>
