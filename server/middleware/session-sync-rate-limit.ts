import { send } from "h3";
import { sendSessionSyncAlreadyEstablished } from "../utils/sessionSyncAck";
import {
	clientIpFromEvent,
	consumeSessionSyncRateLimit,
} from "../utils/sessionSyncRateLimit";

export default defineEventHandler(async (event) => {
	if (process.env.NODE_ENV !== "production") return;
	if (event.method !== "POST") return;
	if (getRequestURL(event).pathname !== "/api/__session") return;

	const result = consumeSessionSyncRateLimit(clientIpFromEvent(event));
	if (result.allowed) return;

	if (getCookie(event, "__session")) {
		return sendSessionSyncAlreadyEstablished(event);
	}

	setResponseStatus(event, 429);
	setHeader(event, "Retry-After", String(result.retryAfterSec));
	setHeader(event, "Content-Type", "text/plain; charset=utf-8");
	setHeader(event, "Cache-Control", "private, no-store");
	return send(event, "Too Many Requests", "text/plain; charset=utf-8");
});