export default defineEventHandler(async (event) => {
	const uid = await requireAuthUid(event);
	const sharedListId = getRouterParam(event, "id") ?? "";
	const targetUid = getRouterParam(event, "uid") ?? "";
	return kickCollaborativeMember(event, uid, sharedListId, targetUid);
});
