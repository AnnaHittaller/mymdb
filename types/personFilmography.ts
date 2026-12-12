import type { MediaType } from "./catalog";

export interface PersonFilmographyCredit {
	id: number;
	mediaType: MediaType;
	title: string;
	year: number | null;
	posterPath: string | null;
	character: string;
}

export type PersonFilmographyResponse = {
	credits: PersonFilmographyCredit[];
};