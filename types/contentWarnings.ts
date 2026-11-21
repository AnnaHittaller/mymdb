import type { TriggerConsensus } from "~/domain/content-warnings/consensus"

export type ContentWarningTopicRow = {
	topicId: number
	topicName: string
	consensus: TriggerConsensus
	yesSum: number
	noSum: number
	severityBreakdown: string | null
	verifiedSeverityLabel: string | null
	dominantSeverityLabel: string | null
}

export type ContentWarningsByTmdbResponse = {
	foundInDtd: boolean
	dtdItemId: number | null
	topics: ContentWarningTopicRow[]
	/** Topics that surface as a concern (consensus yes or early yes below vote threshold). */
	yesCount: number
}