<script setup lang="ts">
import { DTD_TRIGGERS_URL, MAX_TRIGGER_WARNING_TOPIC_PREFS } from "~/constants/dtd"
import type { TriggerWarningTopicTreeGroup } from "~/domain/content-warnings/buildTopicTree"
import { normalizeTriggerWarningPrefs } from "~/domain/user-document/triggerWarningPrefs"

type TopicsResponse = {
	groups: TriggerWarningTopicTreeGroup[]
	topicNamesById: Record<number, string>
}

type GroupAccordionItem = {
	label: string
	value: string
	group: TriggerWarningTopicTreeGroup
}

type CategoryAccordionItem = {
	label: string
	value: string
	topics: { id: number, name: string }[]
}

const { t, locale } = useI18n()
const { topicLabel: dtdTopicLabel, categoryLabel: dtdCategoryLabel, groupLabel: dtdGroupLabel } =
	useDtdLabels()
const userDocument = useUserDocument()
const { triggerWarningPrefs, setTriggerWarningPrefs } = userDocument

const { data: catalog, status } = await useFetch<TopicsResponse>("/api/content-warnings/topics", {
	key: "dtd-topics-catalog",
})

const selectedTopicIds = ref<number[]>([])

watch(
	triggerWarningPrefs,
	(prefs) => {
		selectedTopicIds.value = [...normalizeTriggerWarningPrefs(prefs).topicIds]
	},
	{ immediate: true },
)

const groups = computed(() => catalog.value?.groups ?? [])

const topicNameById = computed(() => catalog.value?.topicNamesById ?? {})

function topicLabel(topicId: number) {
	void locale.value
	const english = topicNameById.value[topicId] ?? String(topicId)
	return dtdTopicLabel(topicId, english)
}

function topicIdsInGroup(group: TriggerWarningTopicTreeGroup): number[] {
	return group.categories.flatMap((category) => category.topics.map((topic) => topic.id))
}

function selectedIdsInGroup(group: TriggerWarningTopicTreeGroup): number[] {
	return topicIdsInGroup(group).filter((id) => selectedTopicIds.value.includes(id))
}

function selectedCountInTopics(topics: { id: number }[]): number {
	return topics.filter((topic) => selectedTopicIds.value.includes(topic.id)).length
}

function groupAccordionLabel(group: TriggerWarningTopicTreeGroup): string {
	void locale.value
	const base = dtdGroupLabel(group.id, group.name, group.shortName)
	const count = selectedIdsInGroup(group).length
	return count > 0 ? `${base} (${count})` : base
}

function categoryAccordionLabel(
	id: number,
	name: string,
	allTopics: { id: number }[],
): string {
	void locale.value
	const base = dtdCategoryLabel(id, name)
	const count = selectedCountInTopics(allTopics)
	return count > 0 ? `${base} (${count})` : base
}

async function persist(ids: number[]) {
	const unique = [...new Set(ids)].slice(0, MAX_TRIGGER_WARNING_TOPIC_PREFS)
	selectedTopicIds.value = unique
	await setTriggerWarningPrefs({ topicIds: unique })
}

async function toggleTopic(topicId: number, checked: boolean) {
	const next = checked
		? [...selectedTopicIds.value, topicId]
		: selectedTopicIds.value.filter((id) => id !== topicId)
	await persist(next)
}

async function selectGroup(group: TriggerWarningTopicTreeGroup, select: boolean) {
	const groupIds = topicIdsInGroup(group)
	const withoutGroup = selectedTopicIds.value.filter((id) => !groupIds.includes(id))
	const next = select ? [...withoutGroup, ...groupIds] : withoutGroup
	await persist(next)
}

const panelFilters = reactive<Record<string, string>>({})

const openMainByGroupId = reactive<Record<number, string[] | undefined>>({})
const openCategoryByGroupId = reactive<Record<number, string[] | undefined>>({})

const COLUMN_MIN_PX = 400
const COLUMN_GAP_PX = 16

const columnsContainerRef = ref<HTMLElement | null>(null)
const columnCount = ref(1)

function updateColumnCount(width: number) {
	if (width < COLUMN_MIN_PX / 4) return
	columnCount.value = Math.max(1, Math.floor((width + COLUMN_GAP_PX) / (COLUMN_MIN_PX + COLUMN_GAP_PX)))
}

function measureColumnCount() {
	const element = columnsContainerRef.value
	if (!element) return
	updateColumnCount(element.getBoundingClientRect().width)
}

onMounted(() => {
	measureColumnCount()
	const element = columnsContainerRef.value
	if (!element || typeof ResizeObserver === "undefined") return
	const observer = new ResizeObserver((entries) => {
		const width = entries[0]?.contentRect.width ?? element.getBoundingClientRect().width
		updateColumnCount(width)
	})
	observer.observe(element)
	onScopeDispose(() => observer.disconnect())
})

watch(locale, () => {
	nextTick(() => {
		measureColumnCount()
		requestAnimationFrame(measureColumnCount)
	})
})

const groupColumns = computed(() => {
	const count = columnCount.value
	const columns: TriggerWarningTopicTreeGroup[][] = Array.from({ length: count }, () => [])
	for (const [index, group] of groups.value.entries()) {
		columns[index % count]!.push(group)
	}
	return columns
})

const triggerWarningAccordionUi = {
	root: "w-full",
	item: "h-fit w-full min-w-0 flex flex-col rounded-[8px] border border-border-default bg-surface-inset overflow-hidden",
	trigger:
		"flex w-full cursor-pointer items-center gap-2 px-4 py-3 text-left text-base font-semibold text-fg-default transition-colors hover:bg-surface-hover",
	content: "px-4 pb-4 text-base",
}

const categoryAccordionUi = {
	root: "flex w-full flex-col gap-2 text-base",
	item: "rounded-[6px] border border-border-default/70 bg-surface-page/40 overflow-hidden",
	trigger:
		"flex w-full cursor-pointer items-center gap-2 px-3 py-2.5 text-left text-base font-medium text-fg-default transition-colors hover:bg-surface-hover",
	content: "px-3 pb-3 text-base",
}

const checkboxClass =
	"min-w-0 cursor-pointer text-base [&_button]:cursor-pointer [&_label]:cursor-pointer [&_label]:text-base [&_label]:break-words"

function groupAccordionItem(group: TriggerWarningTopicTreeGroup): GroupAccordionItem[] {
	return [
		{
			label: groupAccordionLabel(group),
			value: String(group.id),
			group,
		},
	]
}

function filterTopics(topics: { id: number, name: string }[], groupId: number) {
	void locale.value
	const query = (panelFilters[String(groupId)] ?? "").trim().toLowerCase()
	if (!query) return topics
	return topics.filter((topic) =>
		topicLabel(topic.id).toLowerCase().includes(query),
	)
}

function categoryAccordionItems(group: TriggerWarningTopicTreeGroup): CategoryAccordionItem[] {
	return group.categories
		.map((category) => {
			const visible = filterTopics(category.topics, group.id)
			if (!visible.length) return null
			return {
				label: categoryAccordionLabel(category.id, category.name, category.topics),
				value: `${group.id}-${category.id}`,
				topics: visible,
			}
		})
		.filter((entry): entry is CategoryAccordionItem => entry != null)
}

function accordionOpenValues(value: string | string[] | undefined): string[] {
	if (value === undefined) return []
	return Array.isArray(value) ? value : [value]
}

function mainAccordionOpen(groupId: number): string[] {
	return openMainByGroupId[groupId] ?? []
}

function setMainAccordionOpen(groupId: number, value: string | string[] | undefined) {
	openMainByGroupId[groupId] = accordionOpenValues(value)
}

function categoryAccordionOpen(groupId: number): string[] {
	return openCategoryByGroupId[groupId] ?? []
}

function setCategoryAccordionOpen(groupId: number, value: string | string[] | undefined) {
	openCategoryByGroupId[groupId] = accordionOpenValues(value)
}
</script>

<template>
	<div class="space-y-6">
		<div class="space-y-2">
			<p class="text-base text-fg-muted">
				{{ $t("profile.triggerWarningsIntro") }}
			</p>
			<a
				:href="DTD_TRIGGERS_URL"
				target="_blank"
				rel="noopener noreferrer"
				class="text-base text-primary hover:underline">
				{{ $t("profile.triggerWarningsGlossary") }}
			</a>
		</div>

		<p v-if="status === 'pending'" class="text-base text-fg-muted">
			{{ $t("common.loading") }}
		</p>
		<p v-else-if="!groups.length" class="text-base text-fg-muted">
			{{ $t("profile.triggerWarningsLoadError") }}
		</p>

		<template v-else>
			<div class="space-y-2">
				<p class="text-base font-semibold text-fg-default">
					{{ $t("profile.triggerWarningsCommon") }}
				</p>
				<p v-if="!selectedTopicIds.length" class="text-base text-fg-muted">
					{{ $t("profile.triggerWarningsEmpty") }}
				</p>
				<div v-else class="flex flex-wrap gap-2">
					<DiscoverFilterChip
						v-for="topicId in selectedTopicIds"
						:key="topicId"
						:label="topicLabel(topicId)"
						:remove-label="t('common.removeKeyword', { name: topicLabel(topicId) })"
						@click.stop
						@remove="toggleTopic(topicId, false)" />
				</div>
				<p v-if="selectedTopicIds.length" class="text-base text-fg-muted">
					{{
						$t("profile.triggerWarningsSelected", {
							count: selectedTopicIds.length,
							max: MAX_TRIGGER_WARNING_TOPIC_PREFS,
						})
					}}
				</p>
			</div>

			<div
				ref="columnsContainerRef"
				class="grid w-full min-w-0 items-start gap-4"
				:style="{ gridTemplateColumns: `repeat(${columnCount}, minmax(min(100%, ${COLUMN_MIN_PX}px), 1fr))` }">
				<div
					v-for="(columnGroups, columnIndex) in groupColumns"
					:key="columnIndex"
					class="flex min-w-0 flex-col gap-4">
					<div
						v-for="group in columnGroups"
						:key="group.id"
						class="min-w-0 w-full">
						<UAccordion
							type="multiple"
							:model-value="mainAccordionOpen(group.id)"
							:items="groupAccordionItem(group)"
							:ui="triggerWarningAccordionUi"
							@update:model-value="setMainAccordionOpen(group.id, $event)">
							<template #content="{ item }">
								<div class="space-y-4" @click.stop>
									<div class="flex flex-wrap gap-2 pt-2">
										<UButton
											type="button"
											size="sm"
											variant="outline"
											color="neutral"
											class="text-base"
											@click.stop="selectGroup(item.group, true)">
											{{ $t("profile.triggerWarningsSelectAll") }}
										</UButton>
										<UButton
											type="button"
											size="sm"
											variant="ghost"
											color="neutral"
											class="text-base"
											@click.stop="selectGroup(item.group, false)">
											{{ $t("profile.triggerWarningsClearGroup") }}
										</UButton>
									</div>
									<UInput
										v-model="panelFilters[item.group.id]"
										:placeholder="$t('common.search')"
										size="md"
										class="w-full min-w-0 text-base"
										@click.stop />
									<UAccordion
										v-if="categoryAccordionItems(item.group).length"
										type="multiple"
										:model-value="categoryAccordionOpen(item.group.id)"
										:items="categoryAccordionItems(item.group)"
										:ui="categoryAccordionUi"
										@update:model-value="setCategoryAccordionOpen(item.group.id, $event)"
										@click.stop>
										<template #content="{ item: categoryItem }">
											<ul class="space-y-2.5 pt-2" @click.stop>
												<li
													v-for="topic in categoryItem.topics"
													:key="topic.id"
													class="flex min-w-0 items-start gap-2"
													@click.stop>
													<UCheckbox
														:model-value="selectedTopicIds.includes(topic.id)"
														:name="`trigger-${topic.id}`"
														:label="topicLabel(topic.id)"
														size="md"
														:disabled="
															!selectedTopicIds.includes(topic.id)
																&& selectedTopicIds.length >= MAX_TRIGGER_WARNING_TOPIC_PREFS
														"
														:class="checkboxClass"
														:ui="{ label: 'text-base', root: 'cursor-pointer' }"
														@click.stop
														@update:model-value="(checked) => toggleTopic(topic.id, checked === true)" />
												</li>
											</ul>
										</template>
									</UAccordion>
									<p
										v-else-if="(panelFilters[item.group.id] ?? '').trim()"
										class="text-base text-fg-muted">
										{{ $t("browse.noResults") }}
									</p>
								</div>
							</template>
						</UAccordion>
					</div>
				</div>
			</div>
		</template>
	</div>
</template>