import { parseCatalogEntry } from "../../utils/catalogKey";

/** Valid, de-duplicated catalog keys (`movie:550`, `tv:1396`). */
export function normalizeSeenKeys(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	const keys: string[] = [];
	const seen = new Set<string>();
	for (const item of value) {
		if (typeof item !== "string") continue;
		const parsed = parseCatalogEntry(item);
		if (!parsed) continue;
		const key = `${parsed.mediaType}:${parsed.id}`;
		if (seen.has(key)) continue;
		seen.add(key);
		keys.push(key);
	}
	return keys;
}
