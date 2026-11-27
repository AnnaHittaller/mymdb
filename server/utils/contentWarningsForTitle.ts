import {
	compareTopicConcern,
	dominantCommunitySeverityLabel,
	formatSeverityBreakdown,
	triggerConsensus,
	topicSurfacesAsConcern,
	verifiedSeverityLabel,
} from "~/domain/content-warnings/consensus"
import type { MediaType } from "~/types/catalog"
import type { DtdTopicItemStat } from "~/types/dtd"
import {
	fetchMergedTopicItemStats,
	resolveDtdItemIdsForTitle,
	tmdbTitleAndReleaseYear,
} from "./dtdResolveItems"

import type { ContentWarningsByTmdbResponse, ContentWarningTopicRow } from "~/types/contentWarnings"

export type ContentWarningsForTitleResult = ContentWarningsByTmdbResponse

function statToRow(stat: DtdTopicItemStat, severityLevels?: string[]): ContentWarningTopicRow {
	const consensus = triggerConsensus(stat)
	return {
		topicId: stat.topicId,
		topicName: stat.topicName,
		consensus,
		yesSum: stat.yesSum,
		noSum: stat.noSum,
		severityBreakdown: formatSeverityBreakdown(stat.severity),
		verifiedSeverityLabel: verifiedSeverityLabel(stat.severity, severityLevels),
		dominantSeverityLabel: dominantCommunitySeverityLabel(stat.severity),
	}
}

export async function loadContentWarningsForTitle(
	media: MediaType,
	tmdbId: string,
	topicIds: number[],
	severityLevelsByTopicId: Map<number, string[]>,
): Promise<ContentWarningsForTitleResult> {
	if (topicIds.length === 0) {
		return { foundInDtd: false, dtdItemId: null, topics: [], yesCount: 0 }
	}

	const { title, releaseYear } = await tmdbTitleAndReleaseYear(media, tmdbId)

	let resolved: Awaited<ReturnType<typeof resolveDtdItemIdsForTitle>>
	try {
		resolved = await resolveDtdItemIdsForTitle(media, tmdbId, title, releaseYear)
	} catch {
		return { foundInDtd: false, dtdItemId: null, topics: [], yesCount: 0 }
	}

	if (resolved.dtdItemIds.length === 0 || resolved.primaryDtdItemId == null) {
		return { foundInDtd: false, dtdItemId: null, topics: [], yesCount: 0 }
	}

	let mergedStats: DtdTopicItemStat[]
	try {
		mergedStats = await fetchMergedTopicItemStats(resolved.dtdItemIds)
	} catch {
		return { foundInDtd: false, dtdItemId: null, topics: [], yesCount: 0 }
	}

	if (mergedStats.length === 0) {
		return { foundInDtd: false, dtdItemId: resolved.primaryDtdItemId, topics: [], yesCount: 0 }
	}

	const wanted = new Set(topicIds)
	const stats = mergedStats.filter((stat) => wanted.has(stat.topicId))
	const topics = stats.map((stat) =>
		statToRow(stat, severityLevelsByTopicId.get(stat.topicId)),
	)
	const verifiedByTopicId = new Map(
		stats.map((stat) => [stat.topicId, stat.severity?.verified ?? null]),
	)
	topics.sort((left, right) =>
		compareTopicConcern(
			{
				consensus: left.consensus,
				yesSum: left.yesSum,
				noSum: left.noSum,
				verified: verifiedByTopicId.get(left.topicId) ?? null,
			},
			{
				consensus: right.consensus,
				yesSum: right.yesSum,
				noSum: right.noSum,
				verified: verifiedByTopicId.get(right.topicId) ?? null,
			},
		),
	)

	const yesCount = topics.filter((row) =>
		topicSurfacesAsConcern(row.consensus, row.yesSum, row.noSum),
	).length

	return {
		foundInDtd: true,
		dtdItemId: resolved.primaryDtdItemId,
		topics,
		yesCount,
	}
}