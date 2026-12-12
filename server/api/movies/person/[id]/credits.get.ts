import { normalizePersonFilmography } from "~/server/utils/normalizePersonFilmography";
import { fetchTmdbPersonCombinedCredits } from "~/server/utils/tmdbPerson";

export default defineEventHandler(async (event) => {
	const personId = getRouterParam(event, "id") ?? "";
	if (!personId || !/^\d+$/.test(personId)) {
		throw createError({ statusCode: 400, message: "Invalid person id." });
	}

	try {
		const language = event.context.tmdbLanguage ?? resolveTmdbLanguage(event);
		const raw = await fetchTmdbPersonCombinedCredits(personId, language);
		return {
			credits: normalizePersonFilmography(raw.cast),
		};
	} catch {
		throw createError({
			statusCode: 404,
			message: "Error while loading filmography.",
		});
	}
});