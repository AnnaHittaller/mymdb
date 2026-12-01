export type DtdTopicSeverityRollup = {
	levels: string[]
	counts: number[]
	percents: number[]
	total: number
	verified: number | null
}

export type DtdTopicItemStat = {
	topicItemId: number
	yesSum: number
	noSum: number
	numComments: number
	topicId: number
	topicName: string
	itemId: number
	severity: DtdTopicSeverityRollup | null
}

export type DtdItemDetail = {
	id: number
	name: string
	tmdbId?: number | null
	itemTypeName?: string
	topicItemStats?: DtdTopicItemStat[]
}

export type DtdItemSearchResult = {
	id: number
	name: string
	releaseYear?: number
	itemTypeId: number
	itemTypeName: string
	tmdbId?: number | null
}

/** Community rating row from `GET /items/{id}/ratings` (substantive votes only). */
export type DtdRating = {
	id: number
	yes: number
	no: number
	triggerDescription?: string | null
	cueDescription?: string | null
	index1: number
	index2: number
	position1?: number | null
	position2?: number | null
	position3?: number | null
	itemId: number
	topicId: number
	severity?: number | null
}

export type DtdTopic = {
	id: number
	name: string
	topicCategoryId: number
	severityLevels: string[]
}

export type DtdTopicCategory = {
	id: number
	name: string
	topicSuperCategoryId: number
}

export type DtdTopicSuperCategory = {
	id: number
	name: string
	shortName?: string | null
}