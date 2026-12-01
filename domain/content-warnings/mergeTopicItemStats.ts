import type { DtdTopicItemStat, DtdTopicSeverityRollup } from "~/types/dtd"

function pickRicherSeverity(
	left: DtdTopicSeverityRollup | null,
	right: DtdTopicSeverityRollup | null,
): DtdTopicSeverityRollup | null {
	if (!left) return right
	if (!right) return left
	const leftTotal = left.total ?? 0
	const rightTotal = right.total ?? 0
	return rightTotal > leftTotal ? right : left
}

/** Combine stats for the same topic across duplicate DTD item records (e.g. alternate titles). */
export function mergeTopicItemStats(chunks: DtdTopicItemStat[][]): DtdTopicItemStat[] {
	const byTopic = new Map<number, DtdTopicItemStat>()

	for (const stat of chunks.flat()) {
		const existing = byTopic.get(stat.topicId)
		if (!existing) {
			byTopic.set(stat.topicId, { ...stat })
			continue
		}
		byTopic.set(stat.topicId, {
			...existing,
			yesSum: existing.yesSum + stat.yesSum,
			noSum: existing.noSum + stat.noSum,
			numComments: existing.numComments + stat.numComments,
			severity: pickRicherSeverity(existing.severity, stat.severity),
		})
	}

	return [...byTopic.values()]
}