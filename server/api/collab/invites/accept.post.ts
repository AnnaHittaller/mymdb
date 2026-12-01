type AcceptBody = {
	token?: string;
};

export default defineEventHandler(async (event) => {
	const uid = await requireAuthUid(event);
	const body = await readBody<AcceptBody>(event);
	if (typeof body?.token !== "string") {
		throw createError({ statusCode: 400, message: "This invite link is no longer valid.", data: { code: "invalid_invite" } });
	}
	return acceptCollaborativeInvite(event, uid, body.token);
});
