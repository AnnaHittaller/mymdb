import type { MediaType } from "~/types/catalog";
import type { PersonFilmographyCredit } from "~/types/personFilmography";

export type TmdbCombinedCastCredit = {
	id: number;
	media_type?: string;
	title?: string | null;
	name?: string | null;
	character?: string | null;
	poster_path?: string | null;
	release_date?: string | null;
	first_air_date?: string | null;
	adult?: boolean;
};

function parseYear(date: string | null | undefined): number | null {
	if (!date || date.length < 4) return null;
	const year = Number(date.slice(0, 4));
	return Number.isFinite(year) ? year : null;
}

function creditTitle(entry: TmdbCombinedCastCredit): string {
	const raw = entry.media_type === "tv" ? entry.name : entry.title;
	return (raw ?? "").trim();
}

function creditYear(entry: TmdbCombinedCastCredit): number | null {
	return entry.media_type === "tv"
		? parseYear(entry.first_air_date)
		: parseYear(entry.release_date);
}

function isFilmographyMediaType(value: string | undefined): value is MediaType {
	return value === "movie" || value === "tv";
}

function pickBetterCredit(
	current: TmdbCombinedCastCredit,
	incoming: TmdbCombinedCastCredit,
): TmdbCombinedCastCredit {
	const currentHasCharacter = Boolean(current.character?.trim());
	const incomingHasCharacter = Boolean(incoming.character?.trim());
	if (incomingHasCharacter && !currentHasCharacter) return incoming;
	if (currentHasCharacter && !incomingHasCharacter) return current;
	const incomingYear = creditYear(incoming) ?? -1;
	const currentYear = creditYear(current) ?? -1;
	return incomingYear > currentYear ? incoming : current;
}

function dedupeCastCredits(cast: TmdbCombinedCastCredit[]): TmdbCombinedCastCredit[] {
	const byKey = new Map<string, TmdbCombinedCastCredit>();
	for (const entry of cast) {
		if (!isFilmographyMediaType(entry.media_type)) continue;
		const key = `${entry.media_type}:${entry.id}`;
		const existing = byKey.get(key);
		byKey.set(key, existing ? pickBetterCredit(existing, entry) : entry);
	}
	return [...byKey.values()];
}

export function normalizePersonFilmography(
	cast: TmdbCombinedCastCredit[] | undefined,
): PersonFilmographyCredit[] {
	const filtered = (cast ?? []).filter((entry) => entry.adult !== true);
	const deduped = dedupeCastCredits(filtered);

	const credits: PersonFilmographyCredit[] = [];
	for (const entry of deduped) {
		if (!isFilmographyMediaType(entry.media_type)) continue;
		const title = creditTitle(entry);
		if (!title) continue;
		credits.push({
			id: entry.id,
			mediaType: entry.media_type,
			title,
			year: creditYear(entry),
			posterPath: entry.poster_path ?? null,
			character: (entry.character ?? "").trim(),
		});
	}

	credits.sort((a, b) => {
		const yearA = a.year ?? -1;
		const yearB = b.year ?? -1;
		if (yearB !== yearA) return yearB - yearA;
		return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
	});

	return credits;
}