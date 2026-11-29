import type { MediaType } from "../../../../../types/catalog";

type ItemBody = {
	id?: string;
	mediaType?: string;
	title?: string;
	poster?: string | null;
	rating?: number | null;
};

function mediaTypeOf(value: string | undefined): MediaType | null {
	return value === "movie" || value === "tv" ? value : null;
}

export default defineEventHandler(async (event) => {
	const uid = await requireAuthUid(event);
	const sharedListId = getRouterParam(event, "id") ?? "";
	const body = await readBody<ItemBody>(event);
	const mediaType = mediaTypeOf(body?.mediaType);
	if (typeof body?.id !== "string" || !mediaType || typeof body.title !== "string") {
		throw createError({ statusCode: 400, message: "Invalid title.", data: { code: "invalid_item" } });
	}
	return addCollaborativeItem(event, uid, sharedListId, {
		id: body.id,
		mediaType,
		title: body.title,
		poster: body.poster,
		rating: body.rating,
	});
});
