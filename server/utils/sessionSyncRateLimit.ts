import type { H3Event } from "h3";

/** Per-IP cap on POST /api/__session (vuefire session cookie sync). Best-effort on warm serverless instances. */
export const SESSION_SYNC_RATE_LIMIT = {
	windowMs: 60_000,
	maxPerWindow: 15,
} as const;

type Bucket = { count: number; windowStart: number };

const buckets = new Map<string, Bucket>();

export function resetSessionSyncRateLimitForTests(): void {
	buckets.clear();
}

export function clientIpFromEvent(event: H3Event): string {
	const cf = getRequestHeader(event, "cf-connecting-ip");
	if (cf) return cf.trim();
	const xff = getRequestHeader(event, "x-forwarded-for");
	if (xff) return xff.split(",")[0]?.trim() ?? "unknown";
	const nf = getRequestHeader(event, "x-nf-client-connection-ip");
	if (nf) return nf.trim();
	return "unknown";
}

export function consumeSessionSyncRateLimit(
	ip: string,
	now = Date.now(),
): { allowed: true } | { allowed: false; retryAfterSec: number } {
	const { windowMs, maxPerWindow } = SESSION_SYNC_RATE_LIMIT;
	let bucket = buckets.get(ip);
	if (!bucket || now - bucket.windowStart >= windowMs) {
		bucket = { count: 0, windowStart: now };
		buckets.set(ip, bucket);
	}
	bucket.count += 1;
	if (bucket.count > maxPerWindow) {
		const retryAfterSec = Math.max(
			1,
			Math.ceil((bucket.windowStart + windowMs - now) / 1000),
		);
		return { allowed: false, retryAfterSec };
	}
	return { allowed: true };
}