import { describe, expect, it, beforeEach } from "vitest";
import {
	SESSION_SYNC_RATE_LIMIT,
	consumeSessionSyncRateLimit,
	resetSessionSyncRateLimitForTests,
} from "./sessionSyncRateLimit";

describe("consumeSessionSyncRateLimit", () => {
	beforeEach(() => {
		resetSessionSyncRateLimitForTests();
	});

	it("allows up to maxPerWindow requests per window", () => {
		const t0 = 1_000_000;
		const { maxPerWindow } = SESSION_SYNC_RATE_LIMIT;
		for (let i = 0; i < maxPerWindow; i++) {
			expect(consumeSessionSyncRateLimit("1.2.3.4", t0 + i)).toEqual({
				allowed: true,
			});
		}
	});

	it("returns 429 with retry-after after the cap", () => {
		const t0 = 1_000_000;
		const ip = "2003:f7::1";
		const { maxPerWindow, windowMs } = SESSION_SYNC_RATE_LIMIT;
		for (let i = 0; i < maxPerWindow; i++) {
			consumeSessionSyncRateLimit(ip, t0);
		}
		const blocked = consumeSessionSyncRateLimit(ip, t0 + 100);
		expect(blocked.allowed).toBe(false);
		if (!blocked.allowed) {
			expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);
			expect(blocked.retryAfterSec).toBeLessThanOrEqual(60);
		}

		const afterWindow = consumeSessionSyncRateLimit(ip, t0 + windowMs);
		expect(afterWindow).toEqual({ allowed: true });
	});

	it("tracks IPs independently", () => {
		const t0 = 1_000_000;
		const { maxPerWindow } = SESSION_SYNC_RATE_LIMIT;
		for (let i = 0; i < maxPerWindow; i++) {
			consumeSessionSyncRateLimit("a", t0);
		}
		expect(consumeSessionSyncRateLimit("a", t0)).toEqual({
			allowed: false,
			retryAfterSec: expect.any(Number),
		});
		expect(consumeSessionSyncRateLimit("b", t0)).toEqual({ allowed: true });
	});
});