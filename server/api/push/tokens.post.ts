import { getRequestHeader } from "h3";
import { isFcmRegistrationToken } from "../../../domain/push/fcmToken";
import { requireAuthUid } from "../../utils/requireAuthUid";
import { useAdminFirestore } from "../../utils/adminFirestore";
import { registerFcmToken } from "../../utils/fcmTokens";

export default defineEventHandler(async (event) => {
	const uid = await requireAuthUid(event);
	const body = await readBody<{ token?: unknown }>(event);
	if (!isFcmRegistrationToken(body?.token)) {
		throw createError({ statusCode: 400, message: "Invalid device token." });
	}
	const userAgent = getRequestHeader(event, "user-agent")?.slice(0, 180);
	await registerFcmToken(useAdminFirestore(event), uid, body.token, userAgent);
	return { registered: true };
});
