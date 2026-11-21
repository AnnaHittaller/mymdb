import { fetchDtdTopicsCatalog } from "~/server/utils/dtdClient"
import { loadContentWarningsForTitle } from "~/server/utils/contentWarningsForTitle"
import { parseMediaType } from "~/server/utils/tmdbNormalize"

function parseTitleId(value: unknown): string | undefined {
	const raw = String(value ?? "").trim()
	return /^\d+$/.test(raw) ? raw : undefined
}

function parseTopicIds(value: unknown): number[] {
	const raw = String(value ?? "").trim()
	if (!raw) return []
	return raw
		.split(",")
		.map((part) => Number.parseInt(part, 10))
		.filter((id) => Number.isFinite(id) && id > 0)
}

export default defineEventHandler(async (event) => {
	const query = getQuery(event)
	const media = parseMediaType(String(query.media ?? ""))
	const id = parseTitleId(query.id)
	const topicIds = parseTopicIds(query.topics)

	if (!media || !id) {
		throw createError({
			statusCode: 400,
			message: "Valid media and id are required.",
		})
	}

	if (topicIds.length === 0) {
		return {
			foundInDtd: false,
			dtdItemId: null,
			topics: [],
			yesCount: 0,
		} satisfies Awaited<ReturnType<typeof loadContentWarningsForTitle>>
	}

	let severityLevelsByTopicId = new Map<number, string[]>()
	try {
		const { topics } = await fetchDtdTopicsCatalog()
		severityLevelsByTopicId = new Map(topics.map((topic) => [topic.id, topic.severityLevels ?? []]))
	} catch {
		severityLevelsByTopicId = new Map()
	}

	return await loadContentWarningsForTitle(media, id, topicIds, severityLevelsByTopicId)
})