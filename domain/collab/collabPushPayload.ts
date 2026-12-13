export type CollabPushNotice = {
	title: string;
	body: string;
	listId: string;
	path: string;
};

function asRecord(value: unknown): Record<string, unknown> | undefined {
	return value !== null && typeof value === "object" && !Array.isArray(value)
		? value as Record<string, unknown>
		: undefined;
}

function textField(value: unknown): string {
	return typeof value === "string" ? value : "";
}

/** FCM web payloads nest title/body under data, notification, or FCM_MSG. */
export function collabPushNotice(raw: unknown): CollabPushNotice {
	const payload = asRecord(raw) ?? {};
	const fcm = asRecord(payload.FCM_MSG) ?? payload;
	const nested = asRecord(fcm.data);
	const data = nested ?? fcm;
	const inner = asRecord(data.data) ?? data;
	const notification = asRecord(fcm.notification)
		?? asRecord(data.notification)
		?? asRecord(payload.notification);
	return {
		title: textField(inner.title) || textField(data.title) || textField(notification?.title) || "MyMDb",
		body: textField(inner.body) || textField(data.body) || textField(notification?.body),
		listId: textField(inner.sharedListId) || textField(data.sharedListId),
		path: textField(inner.path) || textField(data.path),
	};
}
