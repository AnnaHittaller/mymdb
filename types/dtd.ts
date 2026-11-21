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