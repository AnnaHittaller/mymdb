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

export type ContentWarningEpisodeHit = {
	ratingId: number
	topicId: number
	topicName: string
	triggerDescription: string | null
	cueDescription: string | null
	/** Human-readable playback position when the community supplied timestamps. */
	timestampLabel: string | null
}

export type ContentWarningSeasonEpisodeRow = {
	episodeNumber: number
	hits: ContentWarningEpisodeHit[]
}

export type ContentWarningsTvSeasonResponse = {
	foundInDtd: boolean
	dtdItemId: number | null
	season: number | null
	/** Episodes in this season with at least one matching yes rating. */
	episodes: ContentWarningSeasonEpisodeRow[]
	/** Yes ratings tied to this season but without an episode index. */
	seasonUnspecified: ContentWarningEpisodeHit[]
	/** Yes ratings with no season/episode index on the TV item. */
	seriesUnspecified: ContentWarningEpisodeHit[]
	/** ISO timestamp when this payload was assembled (DTD data may be cached server-side). */
	asOf: string
	/** Server cache TTL for DTD ratings responses, in days. */
	cacheMaxAgeDays: number
	warmed?: boolean
}