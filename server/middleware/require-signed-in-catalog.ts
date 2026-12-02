import { needsSignedInCatalog } from "../utils/needsSignedInCatalog";

export default defineEventHandler(async (event) => {
	const pathname = getRequestURL(event).pathname;
	if (!needsSignedInCatalog(pathname)) return;
	await requireAuthUid(event);
});