<script setup lang="ts">
import { buildLibraryBackup } from "../../domain/library-backup/buildLibraryBackup";
import { toLibraryBackupDocument } from "../../domain/library-backup/toLibraryBackupDocument";
import { LIBRARY_BACKUP_MAX_FILE_BYTES } from "../../types/libraryBackup";

const open = defineModel<boolean>("open", { default: false });

const { lists, movies, seenKeys, moviesInList, theme, locale, catalogPrefs, triggerWarningPrefs } = useUserDocument();
const { t } = useI18n();

const selectedIds = ref<string[]>([]);
const includeSeen = ref(true);
const errorMessage = ref("");

const checkboxClass =
	"min-w-0 cursor-pointer text-base [&_button]:cursor-pointer [&_label]:cursor-pointer [&_label]:text-base [&_label]:break-words";

function source() {
	return toLibraryBackupDocument({
		lists: lists.value,
		movies: movies.value,
		seenKeys: seenKeys.value,
		theme: theme.value,
		locale: locale.value,
		catalogPrefs: catalogPrefs.value,
		triggerWarningPrefs: triggerWarningPrefs.value,
	});
}

const preview = computed(() =>
	buildLibraryBackup(source(), selectedIds.value, includeSeen.value, new Date(0).toISOString()),
);

const hasChoice = computed(() => selectedIds.value.length > 0 || includeSeen.value);

function selectAll() {
	selectedIds.value = lists.value.map((list) => list.id);
	includeSeen.value = true;
}

function clearAll() {
	selectedIds.value = [];
	includeSeen.value = false;
}

function toggleList(listId: string, checked: boolean) {
	selectedIds.value = checked
		? [...selectedIds.value, listId]
		: selectedIds.value.filter((id) => id !== listId);
}

function download() {
	errorMessage.value = "";
	if (!hasChoice.value) return;
	const file = buildLibraryBackup(source(), selectedIds.value, includeSeen.value, new Date().toISOString());
	const json = JSON.stringify(file);
	if (new TextEncoder().encode(json).length > LIBRARY_BACKUP_MAX_FILE_BYTES) {
		errorMessage.value = t("profile.libraryBackup.fileTooLarge");
		return;
	}
	const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
	const anchor = document.createElement("a");
	anchor.href = url;
	anchor.download = `mymdb-library-${file.exportedAt.slice(0, 10)}.json`;
	document.body.appendChild(anchor);
	anchor.click();
	anchor.remove();
	window.setTimeout(() => URL.revokeObjectURL(url), 1000);
	open.value = false;
}

watch(open, (isOpen) => {
	if (!isOpen) return;
	errorMessage.value = "";
	selectAll();
});
</script>

<template>
	<UModal
		v-model:open="open"
		:title="$t('profile.libraryBackup.exportTitle')"
		:ui="{ content: 'max-w-lg', footer: 'justify-end flex-wrap gap-2' }">
		<template #body>
			<div class="space-y-4">
				<p class="text-base text-fg-muted">{{ $t("profile.libraryBackup.exportHint") }}</p>
				<div class="flex flex-wrap gap-2">
					<UButton
						:label="$t('profile.libraryBackup.exportAll')"
						color="neutral"
						variant="outline"
						size="sm"
						@click="selectAll" />
					<UButton
						:label="$t('profile.libraryBackup.clear')"
						color="neutral"
						variant="outline"
						size="sm"
						@click="clearAll" />
				</div>
				<ul class="max-h-80 space-y-2 overflow-y-auto">
					<li
						v-for="list in lists"
						:key="list.id"
						class="flex items-center justify-between gap-3">
						<UCheckbox
							:model-value="selectedIds.includes(list.id)"
							:name="`export-${list.id}`"
							:label="list.name"
							:class="checkboxClass"
							@update:model-value="(checked) => toggleList(list.id, checked === true)" />
						<span class="shrink-0 text-sm text-fg-muted">
							{{ $t("profile.libraryBackup.titleCount", { count: moviesInList(list.id).length }) }}
						</span>
					</li>
					<li class="flex items-center justify-between gap-3">
						<UCheckbox
							:model-value="includeSeen"
							name="export-seen"
							:label="$t('profile.libraryBackup.seen')"
							:class="checkboxClass"
							@update:model-value="(checked) => (includeSeen = checked === true)" />
						<span class="shrink-0 text-sm text-fg-muted">
							{{ $t("profile.libraryBackup.seenCount", { count: seenKeys.length }) }}
						</span>
					</li>
				</ul>
				<p class="text-base text-fg-default">
					{{
						includeSeen
							? $t("profile.libraryBackup.summaryWithSeen", {
								lists: preview.lists.length,
								titles: preview.entries.length,
								seen: preview.seenKeys?.length ?? 0,
							})
							: $t("profile.libraryBackup.summary", {
								lists: preview.lists.length,
								titles: preview.entries.length,
							})
					}}
				</p>
				<p v-if="!hasChoice" class="text-base text-fg-muted">{{ $t("profile.libraryBackup.nothingSelected") }}</p>
				<p v-if="errorMessage" class="text-base text-error">{{ errorMessage }}</p>
			</div>
		</template>
		<template #footer>
			<UButton :label="$t('common.cancel')" color="neutral" variant="outline" @click="open = false" />
			<UButton :label="$t('profile.libraryBackup.download')" :disabled="!hasChoice" @click="download" />
		</template>
	</UModal>
</template>
