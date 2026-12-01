import {
	dtdCategoryMessageKey,
	dtdGroupMessageKey,
	dtdLabelFromI18nKey,
	dtdSeverityLevelMessageKey,
	dtdTopicMessageKey,
} from "~/domain/locale/dtdLabels"

/**
 * Resolves Does-the-Dog-Die catalog labels from i18n (keyed by DTD id).
 * Uses `te` / `t` so labels work with compiled locale messages and update on locale change.
 */
export function useDtdLabels() {
	const { t, te, locale } = useI18n()

	function resolved(key: string, englishFallback: string): string {
		void locale.value
		return dtdLabelFromI18nKey(key, englishFallback, te, t)
	}

	return {
		locale,
		topicLabel(id: number, englishFallback: string) {
			return resolved(dtdTopicMessageKey(id), englishFallback)
		},
		categoryLabel(id: number, englishFallback: string) {
			return resolved(dtdCategoryMessageKey(id), englishFallback)
		},
		groupLabel(id: number, englishFallback: string, shortName?: string | null) {
			const fallback = stringFromOptional(shortName) ?? englishFallback
			return resolved(dtdGroupMessageKey(id), fallback)
		},
		severityLevelLabel(english: string) {
			const trimmed = english.trim()
			if (!trimmed) return english
			const key = dtdSeverityLevelMessageKey(trimmed)
			if (!key) return trimmed
			return resolved(key, trimmed)
		},
	}
}

function stringFromOptional(value: string | null | undefined): string | null {
	if (typeof value !== "string") return null
	const trimmed = value.trim()
	return trimmed || null
}