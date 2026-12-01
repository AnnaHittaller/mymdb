type TransferBody = {
	newOwnerUid?: string;
	leaveFormerOwner?: boolean;
};

export default defineEventHandler(async (event) => {
	const uid = await requireAuthUid(event);
	const sharedListId = getRouterParam(event, "id") ?? "";
	const body = await readBody<TransferBody>(event);
	if (typeof body?.newOwnerUid !== "string") {
		throw createError({
			statusCode: 400,
			message: "Choose an editor to transfer ownership to.",
			data: { code: "not_an_editor" },
		});
	}
	return transferCollaborativeOwnership(
		event,
		uid,
		sharedListId,
		body.newOwnerUid,
		body.leaveFormerOwner === true,
	);
});
