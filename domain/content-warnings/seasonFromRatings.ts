import type { DtdRating } from "~/types/dtd"
import type {
	ContentWarningEpisodeHit,
	ContentWarningSeasonEpisodeRow,
} from "~/types/contentWarnings"

export function formatDtdPlaybackTimestamp(
	position1?: number | null,
	position2?: number | null,
	position3?: number | null,
): string | null {
	const h = position1 ?? 0
	const m = position2 ?? 0
	const s = position3 ?? 0
	if (h === 0 && m === 0 && s === 0) return null
	const parts = [h, m, s].map((part) => String(part).padStart(2, "0"))
	return parts.join(":")
}

export function isYesRating(rating: Pick<DtdRating, "yes">): boolean {
	return rating.yes === 1
}

function toHit(
	rating: DtdRating,
	topicNames: ReadonlyMap<number, string>,
): ContentWarningEpisodeHit {
	return {
		ratingId: rating.id,
		topicId: rating.topicId,
		topicName: topicNames.get(rating.topicId) ?? `Topic ${rating.topicId}`,
		triggerDescription: rating.triggerDescription?.trim() || null,
		cueDescription: rating.cueDescription?.trim() || null,
		timestampLabel: formatDtdPlaybackTimestamp(
			rating.position1,
			rating.position2,
			rating.position3,
		),
	}
}

export type BuildSeasonFromRatingsResult = {
	episodes: ContentWarningSeasonEpisodeRow[]
	seasonUnspecified: ContentWarningEpisodeHit[]
	seriesUnspecified: ContentWarningEpisodeHit[]
}

/** Group substantive yes ratings for a TV season (DTD `index1` / `index2`). */
export function buildSeasonFromRatings(
	ratings: DtdRating[],
	season: number,
	wantedTopicIds: ReadonlySet<number>,
	topicNames: ReadonlyMap<number, string>,
): BuildSeasonFromRatingsResult {
	const seasonUnspecified: ContentWarningEpisodeHit[] = []
	const seriesUnspecified: ContentWarningEpisodeHit[] = []
	const byEpisode = new Map<number, ContentWarningEpisodeHit[]>()

	for (const rating of ratings) {
		if (!isYesRating(rating) || !wantedTopicIds.has(rating.topicId)) continue

		const hit = toHit(rating, topicNames)

		if (rating.index1 < 0) {
			seriesUnspecified.push(hit)
			continue
		}
		if (rating.index1 !== season) continue

		if (rating.index2 < 0) {
			seasonUnspecified.push(hit)
			continue
		}

		const bucket = byEpisode.get(rating.index2) ?? []
		bucket.push(hit)
		byEpisode.set(rating.index2, bucket)
	}

	const episodes = [...byEpisode.entries()]
		.sort(([left], [right]) => left - right)
		.map(([episodeNumber, hits]) => ({ episodeNumber, hits }))

	return { episodes, seasonUnspecified, seriesUnspecified }
}