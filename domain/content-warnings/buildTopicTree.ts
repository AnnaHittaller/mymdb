import type { DtdTopic, DtdTopicCategory, DtdTopicSuperCategory } from "~/types/dtd"

export type TriggerWarningTopicTreeGroup = {
	id: number
	name: string
	shortName: string | null
	categories: {
		id: number
		name: string
		topics: { id: number, name: string }[]
	}[]
}

export function buildTriggerWarningTopicTree(
	superCategories: DtdTopicSuperCategory[],
	categories: DtdTopicCategory[],
	topics: DtdTopic[],
): TriggerWarningTopicTreeGroup[] {
	const topicsByCategory = new Map<number, { id: number, name: string }[]>()
	for (const topic of topics) {
		const list = topicsByCategory.get(topic.topicCategoryId) ?? []
		list.push({ id: topic.id, name: topic.name })
		topicsByCategory.set(topic.topicCategoryId, list)
	}
	for (const list of topicsByCategory.values()) {
		list.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }))
	}

	const categoriesBySuper = new Map<number, TriggerWarningTopicTreeGroup["categories"]>()
	for (const category of categories) {
		const topicList = topicsByCategory.get(category.id) ?? []
		if (topicList.length === 0) continue
		const entry = { id: category.id, name: category.name, topics: topicList }
		const list = categoriesBySuper.get(category.topicSuperCategoryId) ?? []
		list.push(entry)
		categoriesBySuper.set(category.topicSuperCategoryId, list)
	}
	for (const list of categoriesBySuper.values()) {
		list.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }))
	}

	return superCategories
		.map((superCategory) => ({
			id: superCategory.id,
			name: superCategory.name,
			shortName: superCategory.shortName?.trim() || null,
			categories: categoriesBySuper.get(superCategory.id) ?? [],
		}))
		.filter((group) => group.categories.length > 0)
		.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }))
}