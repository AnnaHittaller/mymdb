<script setup lang="ts">
import { LibraryBackupNotReadyError, LibraryBackupTooLargeError } from "../../domain/library-backup/errors";
import type { LibraryImportCollaborativeContext } from "../../domain/library-backup/collaborativeBackup";
import { planLibraryImport, type LibraryImportListPlan, type LibraryImportMode, type LibraryImportResolution, type LibraryImportSelection } from "../../domain/library-backup/planLibraryImport";
import { fetchCollabSnapshotsForLists } from "../../composables/useLibraryBackupCollabSnapshots";
import { isCollaborativeListRef } from "../../domain/library-backup/collaborativeBackup";
import { parseLibraryBackup, type LibraryBackupParseErrorCode } from "../../domain/library-backup/parseLibraryBackup";
import { toLibraryBackupDocument } from "../../domain/library-backup/toLibraryBackupDocument";
import { LIBRARY_BACKUP_MAX_FILE_BYTES, type LibraryBackupFile } from "../../types/libraryBackup";

const open = defineModel<boolean>("open", { default: false });

const { lists, movies, seenKeys, theme, locale, catalogPrefs, triggerWarningPrefs, importLibraryBackup } = useUserDocument();
const user = useCurrentUser();
const db = useFirestore();
const { isOffline } = useOfflineReady();
const importCollabMembers = ref(new Map<string, readonly string[] | null>());
const { t, locale: i18nLocale } = useI18n();
const toast = useToast();

const fileInput = ref<HTMLInputElement | null>(null);
const parsed = ref<LibraryBackupFile | null>(null);
const parseError = ref("");
const selectedKeys = ref<string[]>([]);
const includeSeen = ref(false);
const modes = ref<Record<string, LibraryImportMode>>({});
const resolutions = ref<Record<string, LibraryImportResolution>>({});
const applyModeToAll = ref(false);
const bulkMode = ref<LibraryImportMode>("merge");
const step = ref<"choose" | "review">("choose");
const importing = ref(false);
const importError = ref("");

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

const selection = computed<LibraryImportSelection>(() => {
	const file = parsed.value;
	const selected = file ? selectedKeys.value.filter((key) => file.lists.some((list) => list.key === key)) : [];
	const nextModes: Record<string, LibraryImportMode> = {};
	for (const key of selected) {
		nextModes[key] = applyModeToAll.value ? bulkMode.value : (modes.value[key] ?? "merge");
	}
	return {
		selectedListKeys: selected,
		includeSeen: includeSeen.value && file?.seenKeys !== undefined,
		modes: nextModes,
		resolutions: resolutions.value,
	};
});

const viewerUid = computed(() => user.value?.uid ?? "");

const importCollabContext = computed((): LibraryImportCollaborativeContext | undefined => {
	if (!viewerUid.value) return undefined;
	return {
		viewerUid: viewerUid.value,
		memberUidsBySharedListId: importCollabMembers.value,
	};
});

const plan = computed(() =>
	parsed.value ? planLibraryImport(source(), parsed.value, selection.value, importCollabContext.value) : null,
);

const hasChoice = computed(() => selection.value.selectedListKeys.length > 0 || selection.value.includeSeen);

const canContinue = computed(() =>
	Boolean(parsed.value)
	&& hasChoice.value
	&& plan.value?.ready
	&& !plan.value.exceedsDocumentLimit
	&& !isOffline.value
	&& !importing.value,
);

const showOverwriteWarning = computed(() =>
	plan.value?.lists.some((row) => row.status === "existing" && row.mode === "overwrite") ?? false,
);

const conflictingCount = computed(() => plan.value?.lists.filter((row) => row.status === "existing").length ?? 0);

function reset() {
	parsed.value = null;
	parseError.value = "";
	selectedKeys.value = [];
	includeSeen.value = false;
	modes.value = {};
	resolutions.value = {};
	applyModeToAll.value = false;
	bulkMode.value = "merge";
	step.value = "choose";
	importing.value = false;
	importError.value = "";
	importCollabMembers.value = new Map();
	if (fileInput.value) fileInput.value.value = "";
}

function errorText(code: LibraryBackupParseErrorCode): string {
	if (code === "file_too_large") return t("profile.libraryBackup.fileTooLarge");
	if (code === "unsupported_version") return t("profile.libraryBackup.unsupportedVersion");
	if (code === "wrong_app") return t("profile.libraryBackup.wrongApp");
	return t("profile.libraryBackup.invalidFile");
}

function formatExportedAt(iso: string): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return iso;
	return new Intl.DateTimeFormat(i18nLocale.value, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

async function onFile(event: Event) {
	const input = event.target as HTMLInputElement;
	const file = input.files?.[0];
	parseError.value = "";
	parsed.value = null;
	step.value = "choose";
	if (!file) return;
	if (file.size > LIBRARY_BACKUP_MAX_FILE_BYTES) {
		parseError.value = t("profile.libraryBackup.fileTooLarge");
		return;
	}
	const result = parseLibraryBackup(await file.text());
	if (!result.ok) {
		parseError.value = errorText(result.code);
		return;
	}
	parsed.value = result.file;
	selectedKeys.value = result.file.lists.map((list) => list.key);
	includeSeen.value = result.file.seenKeys !== undefined;
	modes.value = {};
	resolutions.value = {};
	const collabLists = result.file.lists.filter((list) => isCollaborativeListRef(list));
	if (collabLists.length > 0) {
		const stubs = collabLists.map((list) => ({
			id: list.sharedListId,
			kind: "shared" as const,
			sharedListId: list.sharedListId,
			name: list.name,
			renamable: false as const,
			createdAt: new Date(),
		}));
		const snapshots = await fetchCollabSnapshotsForLists(db, stubs);
		const members = new Map<string, readonly string[] | null>();
		for (const list of collabLists) {
			const snap = snapshots.get(list.sharedListId);
			members.set(list.sharedListId, snap?.memberUids ?? null);
		}
		importCollabMembers.value = members;
	} else {
		importCollabMembers.value = new Map();
	}
}

function selectAll() {
	if (!parsed.value) return;
	selectedKeys.value = parsed.value.lists.map((list) => list.key);
	includeSeen.value = parsed.value.seenKeys !== undefined;
}

function clearAll() {
	selectedKeys.value = [];
	includeSeen.value = false;
}

function toggleList(listKey: string, checked: boolean) {
	selectedKeys.value = checked
		? [...selectedKeys.value, listKey]
		: selectedKeys.value.filter((key) => key !== listKey);
}

function setMode(listKey: string, mode: LibraryImportMode) {
	modes.value = { ...modes.value, [listKey]: mode };
}

function setResolution(listKey: string, resolution: LibraryImportResolution) {
	resolutions.value = { ...resolutions.value, [listKey]: resolution };
}

function isChosen(row: LibraryImportListPlan, listId: string): boolean {
	const choice = resolutions.value[row.listKey];
	return choice?.type === "existing" && choice.listId === listId;
}

function needsPick(row: LibraryImportListPlan): boolean {
	return (row.candidates?.length ?? 0) > 1;
}

async function confirmImport() {
	if (!parsed.value || !canContinue.value) return;
	importing.value = true;
	importError.value = "";
	try {
		const result = await importLibraryBackup(parsed.value, selection.value, importCollabContext.value);
		if (!result) return;
		const changed = result.added + result.removed + result.listsCreated + result.seenAdded + result.skippedCap > 0;
		if (!changed) {
			toast.add({ title: t("profile.libraryBackup.importNothing"), color: "neutral" });
		} else {
			toast.add({
				title: t("profile.libraryBackup.importSuccess"),
				description: [
					t("profile.libraryBackup.added", { count: result.added }),
					t("profile.libraryBackup.removed", { count: result.removed }),
					t("profile.libraryBackup.seenAdded", { count: result.seenAdded }),
					t("profile.libraryBackup.skippedCap", { count: result.skippedCap }),
				].join(", "),
				color: "success",
			});
		}
		open.value = false;
	} catch (error: unknown) {
		if (error instanceof LibraryBackupTooLargeError) {
			importError.value = t("profile.libraryBackup.documentTooLarge");
		} else if (error instanceof LibraryBackupNotReadyError) {
			importError.value = t("profile.libraryBackup.pickList", { name: "" });
			step.value = "choose";
		} else {
			importError.value = t("profile.libraryBackup.invalidFile");
		}
	} finally {
		importing.value = false;
	}
}

watch(open, (isOpen) => {
	if (isOpen) reset();
});
</script>

<template>
	<UModal
		v-model:open="open"
		:title="$t('profile.libraryBackup.importTitle')"
		:dismissible="!importing"
		:close="!importing"
		:ui="{ content: 'max-w-lg', footer: 'justify-end flex-wrap gap-2' }">
		<template #body>
			<div class="space-y-4">
				<input
					ref="fileInput"
					type="file"
					accept=".json,application/json"
					class="hidden"
					@change="onFile">
				<UButton
					:label="$t('profile.libraryBackup.chooseFile')"
					color="neutral"
					variant="outline"
					icon="i-heroicons-arrow-up-tray"
					:disabled="importing"
					@click="fileInput?.click()" />
				<p v-if="parseError" class="text-base text-error">{{ parseError }}</p>
				<p v-if="isOffline" class="text-base text-fg-muted">{{ $t("profile.libraryBackup.offline") }}</p>

				<template v-if="parsed && step === 'choose'">
					<p class="text-base text-fg-muted">
						{{ $t("profile.libraryBackup.exportedAt", { date: formatExportedAt(parsed.exportedAt) }) }}
					</p>
					<p class="text-base text-fg-default">
						{{ $t("profile.libraryBackup.summary", { lists: parsed.lists.length, titles: parsed.entries.length }) }}
						<template v-if="parsed.seenKeys">
							· {{ $t("profile.libraryBackup.seenCount", { count: parsed.seenKeys.length }) }}
						</template>
					</p>
					<div class="flex flex-wrap gap-2">
						<UButton :label="$t('profile.libraryBackup.importAll')" color="neutral" variant="outline" size="sm" @click="selectAll" />
						<UButton :label="$t('profile.libraryBackup.clear')" color="neutral" variant="outline" size="sm" @click="clearAll" />
					</div>
					<ul class="max-h-64 space-y-2 overflow-y-auto">
						<li
							v-for="list in parsed.lists"
							:key="list.key"
							class="flex items-center justify-between gap-3">
							<UCheckbox
								:model-value="selectedKeys.includes(list.key)"
								:name="`import-${list.key}`"
								:label="list.name"
								:class="checkboxClass"
								@update:model-value="(checked) => toggleList(list.key, checked === true)" />
						</li>
						<li v-if="parsed.seenKeys" class="flex items-center justify-between gap-3">
							<UCheckbox
								:model-value="includeSeen"
								name="import-seen"
								:label="$t('profile.libraryBackup.seen')"
								:class="checkboxClass"
								@update:model-value="(checked) => (includeSeen = checked === true)" />
							<span class="shrink-0 text-sm text-fg-muted">
								{{ $t("profile.libraryBackup.seenCount", { count: parsed.seenKeys.length }) }}
							</span>
						</li>
					</ul>

					<div v-if="plan && conflictingCount > 1" class="space-y-2">
						<UCheckbox
							:model-value="applyModeToAll"
							name="import-mode-all"
							:label="$t('profile.libraryBackup.applyModeToAll')"
							:class="checkboxClass"
							@update:model-value="(checked) => (applyModeToAll = checked === true)" />
						<div v-if="applyModeToAll" class="flex flex-wrap gap-2">
							<UButton size="sm" :variant="bulkMode === 'merge' ? 'solid' : 'outline'" :label="$t('profile.libraryBackup.merge')" @click="bulkMode = 'merge'" />
							<UButton size="sm" color="neutral" :variant="bulkMode === 'overwrite' ? 'solid' : 'outline'" :label="$t('profile.libraryBackup.overwrite')" @click="bulkMode = 'overwrite'" />
						</div>
					</div>

					<ul v-if="plan" class="space-y-3">
						<li
							v-for="row in plan.lists"
							:key="`${row.listKey}-choice`"
							class="space-y-2 rounded-lg border border-border-default p-3">
							<p class="text-base text-fg-default">{{ row.localName || row.backupName }}</p>
							<p v-if="row.status === 'create'" class="text-sm text-fg-muted">
								{{ $t("profile.libraryBackup.willCreate", { name: row.localName || row.backupName }) }}
							</p>
							<p v-else-if="row.status === 'existing' && !needsPick(row)" class="text-sm text-fg-muted">
								{{ $t("profile.libraryBackup.matchesList", { name: row.localName || row.backupName }) }}
							</p>
							<p v-else-if="needsPick(row)" class="text-sm text-fg-muted">
								{{ $t("profile.libraryBackup.pickList", { name: row.backupName }) }}
							</p>
							<template v-if="row.status === 'collaborative'">
								<p v-if="row.collaborativeForked" class="text-sm text-fg-muted">
									{{ $t("profile.libraryBackup.collabFork") }}
								</p>
								<p v-if="row.collaborativePointerLost" class="text-sm text-fg-muted">
									{{ $t("profile.libraryBackup.collabLinkLost") }}
								</p>
								<p
									v-else-if="!row.collaborativeForked"
									class="text-sm text-fg-muted">
									{{ $t("profile.libraryBackup.collabPointerRestore") }}
								</p>
							</template>
							<p v-else-if="row.blockReason === 'custom_cap'" class="text-sm text-error">
								{{ $t("profile.libraryBackup.customCap", { name: row.backupName }) }}
							</p>
							<div v-if="needsPick(row)" class="flex flex-wrap gap-2">
								<UButton
									v-for="candidate in row.candidates"
									:key="candidate.id"
									size="sm"
									color="neutral"
									:variant="isChosen(row, candidate.id) ? 'solid' : 'outline'"
									:label="candidate.name"
									@click="setResolution(row.listKey, { type: 'existing', listId: candidate.id })" />
								<UButton
									size="sm"
									color="neutral"
									:variant="resolutions[row.listKey]?.type === 'create' ? 'solid' : 'outline'"
									:label="$t('profile.libraryBackup.createNew')"
									@click="setResolution(row.listKey, { type: 'create' })" />
							</div>
							<div
								v-if="row.status === 'existing' && !applyModeToAll && row.kind !== 'collaborative'"
								class="flex flex-wrap gap-2">
								<UButton size="sm" :variant="row.mode === 'merge' ? 'solid' : 'outline'" :label="$t('profile.libraryBackup.merge')" @click="setMode(row.listKey, 'merge')" />
								<UButton size="sm" color="neutral" :variant="row.mode === 'overwrite' ? 'solid' : 'outline'" :label="$t('profile.libraryBackup.overwrite')" @click="setMode(row.listKey, 'overwrite')" />
							</div>
						</li>
					</ul>
					<p v-if="showOverwriteWarning" class="text-base text-fg-muted">{{ $t("profile.libraryBackup.overwriteWarning") }}</p>
					<p v-if="parsed && !hasChoice" class="text-base text-fg-muted">{{ $t("profile.libraryBackup.nothingSelected") }}</p>
					<p v-if="plan?.exceedsDocumentLimit" class="text-base text-error">{{ $t("profile.libraryBackup.documentTooLarge") }}</p>
				</template>

				<template v-else-if="parsed && plan && step === 'review'">
					<ul class="space-y-2 text-base text-fg-default">
						<li>{{ $t("profile.libraryBackup.added", { count: plan.added }) }}</li>
						<li>{{ $t("profile.libraryBackup.removed", { count: plan.removed }) }}</li>
						<li>{{ $t("profile.libraryBackup.unchanged", { count: plan.unchanged }) }}</li>
						<li>{{ $t("profile.libraryBackup.skippedCap", { count: plan.skippedCap }) }}</li>
						<li>{{ $t("profile.libraryBackup.listsCreated", { count: plan.listsCreated }) }}</li>
						<li>{{ $t("profile.libraryBackup.seenAdded", { count: plan.seenAdded }) }}</li>
					</ul>
					<p v-if="showOverwriteWarning" class="text-base text-fg-muted">{{ $t("profile.libraryBackup.overwriteWarning") }}</p>
				</template>
				<p v-if="importError" class="text-base text-error">{{ importError }}</p>
			</div>
		</template>
		<template #footer>
			<UButton
				:label="$t('common.cancel')"
				color="neutral"
				variant="outline"
				:disabled="importing"
				@click="open = false" />
			<UButton
				v-if="step === 'review'"
				:label="$t('profile.libraryBackup.back')"
				color="neutral"
				variant="outline"
				:disabled="importing"
				@click="step = 'choose'" />
			<UButton
				v-if="step === 'choose'"
				:label="$t('profile.libraryBackup.review')"
				:disabled="!canContinue"
				@click="step = 'review'" />
			<UButton
				v-else
				:label="$t('profile.libraryBackup.confirmImport')"
				:loading="importing"
				:disabled="!canContinue"
				@click="confirmImport" />
		</template>
	</UModal>
</template>
