function asRecord(value: unknown): Record<string, unknown> | null {
	return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

export function collabErrorCode(error: unknown): string | undefined {
	const payload = asRecord(error);
	const data = asRecord(payload?.data) ?? payload;
	if (!data) return undefined;
	const nested = asRecord(data.data);
	if (typeof nested?.code === "string") return nested.code;
	if (typeof data.code === "string") return data.code;
	return undefined;
}

export function collabErrorMessage(error: unknown, fallback: string): string {
	const payload = asRecord(error);
	const data = asRecord(payload?.data);
	if (typeof data?.message === "string" && data.message.trim()) return data.message;
	if (error instanceof Error && error.message.trim()) return error.message;
	return fallback;
}
