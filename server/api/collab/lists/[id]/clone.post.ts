type CloneBody = {
	name?: string;
};

export default defineEventHandler(async (event) => {
	const uid = await requireAuthUid(event);
	const sharedListId = getRouterParam(event, "id") ?? "";
	const body = await readBody<CloneBody>(event);
	const name = typeof body?.name === "string" ? body.name : undefined;
	return cloneCollaborativeList(event, uid, sharedListId, name);
});
