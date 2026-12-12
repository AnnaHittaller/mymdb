import { PERSON_FILMOGRAPHY_CACHE_DURATION } from "~/constants/movie";
import type { TmdbCombinedCastCredit } from "~/server/utils/normalizePersonFilmography";

export type TmdbPersonCombinedCredits = {
	cast?: TmdbCombinedCastCredit[];
};

export const fetchTmdbPersonCombinedCredits = defineCachedFunction(
	async (id: string, language = "en-US") => {
		const config = useRuntimeConfig();
		return await $fetch<TmdbPersonCombinedCredits>(
			`${config.apiBaseUrl}/person/${id}/combined_credits?language=${encodeURIComponent(language)}`,
			{
				method: "GET",
				headers: {
					accept: "application/json",
					Authorization: `Bearer ${config.apiBearerToken}`,
				},
			},
		);
	},
	{
		maxAge: PERSON_FILMOGRAPHY_CACHE_DURATION / 1000,
		name: "tmdb-person-combined-credits",
		getKey: (id: string, language = "en-US") => `${id}:${language}`,
	},
);