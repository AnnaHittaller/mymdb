import { MAX_TRIGGER_WARNING_TOPIC_PREFS } from "~/constants/dtd"

export type TriggerWarningPrefs = {
	topicIds: number[]
}

export const DEFAULT_TRIGGER_WARNING_PREFS: TriggerWarningPrefs = {
	topicIds: [],
}

function normalizeTopicIds(ids: unknown): number[] {
	if (!Array.isArray(ids)) return []
	const seen = new Set<number>()
	const result: number[] = []
	for (const entry of ids) {
		const id = typeof entry === "number" ? entry : Number(entry)
		if (!Number.isFinite(id) || id <= 0 || seen.has(id)) continue
		seen.add(id)
		result.push(id)
		if (result.length >= MAX_TRIGGER_WARNING_TOPIC_PREFS) break
	}
	return result
}

export function normalizeTriggerWarningPrefs(value: unknown): TriggerWarningPrefs {
	if (!value || typeof value !== "object") {
		return { ...DEFAULT_TRIGGER_WARNING_PREFS }
	}
	const record = value as Record<string, unknown>
	return {
		topicIds: normalizeTopicIds(record.topicIds),
	}
}