import { isFcmRegistrationToken } from "../../../domain/push/fcmToken";
import { requireAuthUid } from "../../utils/requireAuthUid";
import { useAdminFirestore } from "../../utils/adminFirestore";
import { deleteFcmToken } from "../../utils/fcmTokens";

export default defineEventHandler(async (event) => {
	const uid = await requireAuthUid(event);
	const body = await readBody<{ token?: unknown }>(event);
	if (!isFcmRegistrationToken(body?.token)) {
		throw createError({ statusCode: 400, message: "Invalid device token." });
	}
	await deleteFcmToken(useAdminFirestore(event), uid, body.token);
	return { removed: true };
});
