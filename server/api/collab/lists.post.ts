type CreateBody = {
	listId?: string;
};

export default defineEventHandler(async (event) => {
	const uid = await requireAuthUid(event);
	const body = await readBody<CreateBody>(event);
	const listId = typeof body?.listId === "string" ? body.listId.trim() : "";
	if (!listId) {
		throw createError({ statusCode: 400, message: "Missing listId." });
	}
	return createCollaborativeList(event, uid, listId);
});
