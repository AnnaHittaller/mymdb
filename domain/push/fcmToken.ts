import { createHash } from "node:crypto";

export const MAX_FCM_TOKENS_PER_USER = 10;

export function fcmTokenHash(token: string): string {
	return createHash("sha256").update(token).digest("hex");
}

export function isFcmRegistrationToken(value: unknown): value is string {
	return typeof value === "string" && value.length >= 20 && value.length <= 4096 && !/\s/.test(value);
}
