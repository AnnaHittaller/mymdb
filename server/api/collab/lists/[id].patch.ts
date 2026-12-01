type RenameBody = {
	name?: string;
};

export default defineEventHandler(async (event) => {
	const uid = await requireAuthUid(event);
	const sharedListId = getRouterParam(event, "id") ?? "";
	const body = await readBody<RenameBody>(event);
	if (typeof body?.name !== "string") {
		throw createError({ statusCode: 400, message: "Invalid list name." });
	}
	return renameCollaborativeList(event, uid, sharedListId, body.name);
});
