import { normalizeAppLocale } from "./appLocale"

export type DtdLocaleMessages = {
	dtd?: {
		topics?: Record<string, string>
		categories?: Record<string, string>
		groups?: Record<string, string>
		severityLevels?: Record<string, string>
	}
}

/** Stable i18n key segment for DTD severity vocabulary (English source label). */
export function dtdSeverityLevelSlug(english: string): string {
	return english
		.trim()
		.toLowerCase()
		.replace(/['"]/g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
}

export function dtdSeverityLevelMessageKey(english: string): string {
	const slug = dtdSeverityLevelSlug(english)
	return slug ? `dtd.severityLevels.${slug}` : ""
}

export function dtdTopicMessageKey(id: number): string {
	return `dtd.topics.${id}`
}

export function dtdCategoryMessageKey(id: number): string {
	return `dtd.categories.${id}`
}

export function dtdGroupMessageKey(id: number): string {
	return `dtd.groups.${id}`
}

function stringFromUnknown(raw: unknown): string | null {
	if (typeof raw !== "string") return null
	const trimmed = raw.trim()
	return trimmed || null
}

function dtdString(
	tree: DtdLocaleMessages,
	kind: keyof NonNullable<DtdLocaleMessages["dtd"]>,
	id: number,
	englishFallback: string,
): string {
	return stringFromUnknown(tree.dtd?.[kind]?.[String(id)]) ?? englishFallback
}

/** Resolve a message key via vue-i18n (`te` / `t`); safe when messages are compiled. */
export function dtdLabelFromI18nKey(
	key: string,
	englishFallback: string,
	exists: (key: string) => boolean,
	translate: (key: string) => unknown,
): string {
	if (!exists(key)) return englishFallback
	return stringFromUnknown(translate(key)) ?? englishFallback
}

export function dtdTopicLabel(
	id: number,
	englishFallback: string,
	_locale: string,
	messages: DtdLocaleMessages,
): string {
	void normalizeAppLocale(_locale)
	return dtdString(messages, "topics", id, englishFallback)
}

export function dtdCategoryLabel(
	id: number,
	englishFallback: string,
	messages: DtdLocaleMessages,
): string {
	return dtdString(messages, "categories", id, englishFallback)
}

export function dtdGroupLabel(
	id: number,
	englishFallback: string,
	shortName: string | null | undefined,
	messages: DtdLocaleMessages,
): string {
	const english = shortName?.trim() || englishFallback
	return dtdString(messages, "groups", id, english)
}