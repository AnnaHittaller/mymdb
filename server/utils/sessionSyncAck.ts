import { send } from "h3";
import type { H3Event } from "h3";

/** VueFire treats 201 as success; avoid 429 when a session cookie already exists (retry loops). */
export function sendSessionSyncAlreadyEstablished(event: H3Event) {
	setResponseStatus(event, 201);
	setHeader(event, "Cache-Control", "private, no-store");
	return send(event, "", "text/plain; charset=utf-8");
}