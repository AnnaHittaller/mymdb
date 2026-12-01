export default defineEventHandler(async (event) => {
	const uid = await requireAuthUid(event);
	const sharedListId = getRouterParam(event, "id") ?? "";
	return deleteCollaborativeList(event, uid, sharedListId);
});
