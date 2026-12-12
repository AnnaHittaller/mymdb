<script setup lang="ts">
const open = ref(false);
const {
	promptOpen: pushPromptOpen,
	busy: pushBusy,
	iosHint: pushIosHint,
	enableAccount: enablePush,
	declinePrompt: declinePush,
} = useCollabPush();
const { $pwa } = useNuxtApp();
const { isTouchMode } = useTouchMode();

onMounted(() => {
	const pwa = $pwa;
	if (!pwa) return;

	watch(
		() => isTouchMode.value && pwa.showInstallPrompt && !pwa.isPWAInstalled,
		(shouldOpen) => {
			if (shouldOpen) {
				open.value = true;
			}
		},
		{ immediate: true },
	);
});

async function install() {
	await $pwa?.install();
	open.value = false;
}

function dismiss() {
	$pwa?.cancelInstall();
	open.value = false;
}
</script>

<template>
	<div class="contents">
		<UToaster :duration="5000" :progress="true" :expand="false" :ui="{ viewport: 'z-[1200]' }" />
		<UModal
			v-model:open="open"
			:title="$t('pwa.installModalTitle')"
			:dismissible="false"
			:ui="{ content: 'max-w-md' }">
			<template #body>
				<div class="space-y-4 p-2">
					<p class="text-lg text-fg-muted">{{ $t("pwa.installModalBody") }}</p>
					<p class="text-sm text-fg-muted">{{ $t("pwa.installModalProfileHint") }}</p>
					<div class="flex flex-col gap-2 pt-2">
						<UButton
							block
							size="lg"
							icon="i-heroicons-arrow-down-tray"
							:label="$t('profile.install')"
							@click="install" />
						<UButton
							block
							size="lg"
							variant="outline"
							color="neutral"
							:label="$t('profile.notNow')"
							@click="dismiss" />
					</div>
				</div>
			</template>
		</UModal>
		<UModal
			v-model:open="pushPromptOpen"
			:title="$t('profile.notificationsPromptTitle')"
			:dismissible="false"
			:ui="{ content: 'max-w-md' }">
			<template #body>
				<div class="space-y-4 p-2">
					<p class="text-lg text-fg-muted">{{ $t("profile.notificationsPromptBody") }}</p>
					<p v-if="pushIosHint" class="text-sm text-fg-muted">{{ $t("profile.notificationsIosHint") }}</p>
					<NuxtLink to="/legal#privacy" class="text-sm text-primary hover:underline">
						{{ $t("profile.notificationsLegal") }}
					</NuxtLink>
					<div class="flex flex-col gap-2 pt-2">
						<UButton
							block
							size="lg"
							:loading="pushBusy"
							:label="$t('profile.notificationsEnable')"
							@click="enablePush()" />
						<UButton
							block
							size="lg"
							variant="outline"
							color="neutral"
							:disabled="pushBusy"
							:label="$t('profile.notificationsNotNow')"
							@click="declinePush()" />
					</div>
				</div>
			</template>
		</UModal>
	</div>
</template>
