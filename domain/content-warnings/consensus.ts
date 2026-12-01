import type { DtdTopicItemStat, DtdTopicSeverityRollup } from "~/types/dtd"

export type TriggerConsensus = "yes" | "no" | "unclear" | "insufficient"

const MIN_VOTES_FOR_CONSENSUS = 3

export function triggerConsensus(stat: Pick<DtdTopicItemStat, "yesSum" | "noSum">): TriggerConsensus {
	const total = stat.yesSum + stat.noSum
	if (total < MIN_VOTES_FOR_CONSENSUS) {
		return "insufficient"
	}
	if (stat.yesSum > stat.noSum) {
		return "yes"
	}
	if (stat.noSum > stat.yesSum) {
		return "no"
	}
	return "unclear"
}

export function verifiedSeverityLabel(
	severity: DtdTopicSeverityRollup | null,
	severityLevels: string[] | undefined,
): string | null {
	if (!severity?.verified || !severityLevels?.length) {
		return null
	}
	const index = severity.verified - 1
	if (index < 0 || index >= severityLevels.length) {
		return null
	}
	return severityLevels[index] ?? null
}

export function dominantCommunitySeverityLabel(severity: DtdTopicSeverityRollup | null): string | null {
	if (!severity?.levels?.length || !severity.counts?.length) {
		return null
	}
	let bestIndex = -1
	let bestCount = -1
	for (let i = 0; i < severity.counts.length; i++) {
		const count = severity.counts[i] ?? 0
		if (count > bestCount) {
			bestCount = count
			bestIndex = i
		}
	}
	if (bestIndex < 0 || bestCount <= 0) {
		return null
	}
	return severity.levels[bestIndex] ?? null
}

export function formatSeverityBreakdown(severity: DtdTopicSeverityRollup | null): string | null {
	if (!severity?.levels?.length || !severity.percents?.length) {
		return null
	}
	const parts: string[] = []
	for (let i = 0; i < severity.levels.length; i++) {
		const label = severity.levels[i]
		const percent = severity.percents[i]
		if (label == null || percent == null || percent <= 0) continue
		parts.push(`${label} ${Math.round(percent)}%`)
	}
	return parts.length ? parts.join(" · ") : null
}

/** Whether a topic should appear as a content concern in the UI (includes early yes votes). */
export function topicSurfacesAsConcern(
	consensus: TriggerConsensus,
	yesSum: number,
	noSum: number,
): boolean {
	if (consensus === "yes") return true
	if (consensus === "insufficient" && yesSum > 0 && yesSum > noSum) return true
	return false
}

function concernSortRank(consensus: TriggerConsensus, yesSum: number, noSum: number): number {
	if (consensus === "yes") return 0
	if (consensus === "insufficient" && yesSum > 0 && yesSum > noSum) return 1
	if (consensus === "unclear") return 2
	if (consensus === "no") return 3
	return 4
}

export function compareTopicConcern(
	left: { consensus: TriggerConsensus, yesSum: number, noSum: number, verified: number | null },
	right: { consensus: TriggerConsensus, yesSum: number, noSum: number, verified: number | null },
): number {
	const cr =
		concernSortRank(left.consensus, left.yesSum, left.noSum)
		- concernSortRank(right.consensus, right.yesSum, right.noSum)
	if (cr !== 0) return cr
	const vr = (right.verified ?? 0) - (left.verified ?? 0)
	if (vr !== 0) return vr
	return right.yesSum - left.yesSum
}