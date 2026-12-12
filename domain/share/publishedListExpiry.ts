import { PUBLISHED_LIST_RETENTION_MS } from "../../constants/share";

export function publishedListExpireAtMillis(fromMs: number = Date.now()): number {
	return fromMs + PUBLISHED_LIST_RETENTION_MS;
}

export function isShareSnapshotExpired(expireAtMs: number, nowMs: number = Date.now()): boolean {
	return expireAtMs <= nowMs;
}

/** Parses a Firestore `Timestamp` (Admin SDK or plain seconds/nanos object). */
export function parseStoredExpireAtMillis(value: unknown): number | null {
	if (value == null || typeof value !== "object") {
		return null;
	}
	const row = value as Record<string, unknown>;
	if (typeof row.toMillis === "function") {
		return (row as { toMillis: () => number }).toMillis();
	}
	const seconds = row.seconds ?? row._seconds;
	if (typeof seconds === "number") {
		const nanos = row.nanoseconds ?? row._nanoseconds;
		const extraMs = typeof nanos === "number" ? Math.floor(nanos / 1_000_000) : 0;
		return seconds * 1000 + extraMs;
	}
	return null;
}

/** True when a `publishedLists` row should be removed (purge job or read-time delete). */
export function shouldPurgePublishedListSnapshot(
	data: Record<string, unknown>,
	nowMs: number = Date.now(),
): boolean {
	const expireAtMs = parseStoredExpireAtMillis(data.expireAt);
	if (expireAtMs !== null) {
		return isShareSnapshotExpired(expireAtMs, nowMs);
	}
	const createdAt = data.createdAt;
	if (typeof createdAt === "string") {
		const createdMs = Date.parse(createdAt);
		if (!Number.isNaN(createdMs)) {
			return createdMs + PUBLISHED_LIST_RETENTION_MS <= nowMs;
		}
	}
	return false;
}