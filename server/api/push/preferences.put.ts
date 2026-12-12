import { requireAuthUid } from "../../utils/requireAuthUid";
import { useAdminFirestore } from "../../utils/adminFirestore";

export default defineEventHandler(async (event) => {
	const uid = await requireAuthUid(event);
	const body = await readBody<{ enabled?: unknown }>(event);
	if (typeof body?.enabled !== "boolean") {
		throw createError({ statusCode: 400, message: "Invalid notification preference." });
	}
	const db = useAdminFirestore(event);
	const ref = db.collection("users").doc(uid);
	const snap = await ref.get();
	if (!snap.exists) {
		throw createError({ statusCode: 404, message: "User library not found." });
	}
	await ref.set({ collabPushEnabled: body.enabled }, { merge: true });
	return { enabled: body.enabled };
});
