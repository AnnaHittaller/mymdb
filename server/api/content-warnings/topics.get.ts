import { buildTriggerWarningTopicTree } from "~/domain/content-warnings/buildTopicTree"
import { fetchDtdTopicsCatalog } from "~/server/utils/dtdClient"

export default defineCachedEventHandler(
	async () => {
		const { topics, categories, superCategories } = await fetchDtdTopicsCatalog()
		const groups = buildTriggerWarningTopicTree(superCategories, categories, topics)
		const severityLevelsByTopicId: Record<number, string[]> = {}
		for (const topic of topics) {
			severityLevelsByTopicId[topic.id] = topic.severityLevels ?? []
		}
		return { groups, severityLevelsByTopicId, topicNamesById: Object.fromEntries(topics.map((t) => [t.id, t.name])) }
	},
	{
		maxAge: 7 * 24 * 60 * 60,
		name: "content-warnings-topics",
		getKey: () => "v1",
	},
)