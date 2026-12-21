<template>
	<UModal v-model:open="open" :title="$t('auth.googleGuideTitle')" :ui="{ content: 'max-w-md' }">
		<template #body>
			<div class="space-y-4 p-2">
				<ul class="list-disc space-y-2 pl-5 text-sm text-fg-muted">
					<li>{{ $t('auth.googleGuideLinked') }}</li>
					<li>{{ $t('auth.googleGuideFirstLink') }}</li>
					<li>{{ $t('auth.googleGuideGoogleOnly') }}</li>
				</ul>
				<p v-if="variant === 'missing-password'" class="text-sm text-amber-500/90">
					{{ $t('auth.googleGuideMissingPassword') }}
				</p>
				<UCheckbox
					v-if="variant === 'missing-both'"
					v-model="skipGoogleGuide"
					name="skip-google-guide"
					:label="$t('auth.googleGuideRememberGoogleOnly')"
					class="text-sm" />
				<div class="flex flex-col gap-2 pt-2">
					<UButton block :loading="loading" @click="continueGoogleOnly">
						{{ $t('auth.continueWithGoogle') }}
					</UButton>
					<UButton variant="outline" color="neutral" block @click="useFormFirst">
						{{ $t('auth.useEmailPasswordAbove') }}
					</UButton>
				</div>
			</div>
		</template>
	</UModal>
</template>

<script setup lang="ts">
import { setSkipGoogleGuide } from "~/composables/skipGoogleSignInGuide";

const open = defineModel<boolean>("open", { default: false });

const props = defineProps<{
	variant: "missing-both" | "missing-password";
	loading: boolean;
}>();

const skipGoogleGuide = ref(false);

watch(
	() => open.value,
	(isOpen) => {
		if (isOpen && props.variant === "missing-both") {
			skipGoogleGuide.value = false;
		}
	},
);

const emit = defineEmits<{
	useFormFirst: [];
	continueGoogleOnly: [];
}>();

function useFormFirst() {
	emit("useFormFirst");
	open.value = false;
}

function continueGoogleOnly() {
	if (props.variant === "missing-both" && skipGoogleGuide.value) {
		setSkipGoogleGuide();
	}
	emit("continueGoogleOnly");
}
</script>