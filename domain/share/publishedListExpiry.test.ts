import { describe, expect, it } from "vitest";
import { PUBLISHED_LIST_RETENTION_MS } from "../../constants/share";
import {
	isShareSnapshotExpired,
	parseStoredExpireAtMillis,
	publishedListExpireAtMillis,
	shouldPurgePublishedListSnapshot,
} from "./publishedListExpiry";

describe("publishedListExpiry", () => {
	const NOW = 1_700_000_000_000;

	it("adds retention to the anchor time", () => {
		expect(publishedListExpireAtMillis(NOW)).toBe(NOW + PUBLISHED_LIST_RETENTION_MS);
	});

	it("parses Timestamp-like values", () => {
		expect(parseStoredExpireAtMillis({ toMillis: () => NOW })).toBe(NOW);
		expect(parseStoredExpireAtMillis({ seconds: 1_700_000_000, nanoseconds: 0 })).toBe(
			1_700_000_000_000,
		);
	});

	it("returns null for missing or invalid expireAt", () => {
		expect(parseStoredExpireAtMillis(undefined)).toBeNull();
		expect(parseStoredExpireAtMillis("2024-01-01T00:00:00.000Z")).toBeNull();
		expect(parseStoredExpireAtMillis(1_234)).toBeNull();
	});

	it("treats expireAt at or before now as expired", () => {
		expect(isShareSnapshotExpired(NOW, NOW)).toBe(true);
		expect(isShareSnapshotExpired(NOW - 1, NOW)).toBe(true);
		expect(isShareSnapshotExpired(NOW + 1, NOW)).toBe(false);
	});

	it("purges by expireAt or legacy createdAt", () => {
		expect(
			shouldPurgePublishedListSnapshot({ expireAt: { toMillis: () => NOW - 1 } }, NOW),
		).toBe(true);
		expect(
			shouldPurgePublishedListSnapshot({ expireAt: { toMillis: () => NOW + 1 } }, NOW),
		).toBe(false);
		const oldCreated = new Date(NOW - PUBLISHED_LIST_RETENTION_MS - 1).toISOString();
		expect(shouldPurgePublishedListSnapshot({ createdAt: oldCreated }, NOW)).toBe(true);
		expect(
			shouldPurgePublishedListSnapshot({ createdAt: new Date(NOW).toISOString() }, NOW),
		).toBe(false);
	});
});