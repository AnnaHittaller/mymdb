export type MediaType = "movie" | "tv";

export interface CatalogCard {
	id: number;
	mediaType: MediaType;
	title: string;
	popularity?: number;
	poster: string | null;
	backdrop: string | null;
	genres: string[];
	rating: number;
	releaseYear: number | null;
	/** TV only: year of last aired episode (from TMDB `last_air_date`). */
	lastAirYear?: number | null;
	/** TV only: TMDB series status (e.g. Ended, Returning Series). */
	status?: string | null;
}

/** Detail-page “You may also like” row (API recommendations). */
export type RelatedCard = Pick<
	CatalogCard,
	"id" | "mediaType" | "title" | "poster" | "rating" | "genres" | "releaseYear" | "lastAirYear" | "status"
>;

export type BrowseMode = "search" | "discover";

export interface BrowseListing {
	mode: BrowseMode;
	results: CatalogCard[];
	total_pages?: number;
	has_more: boolean;
}

export interface TrendingItem extends CatalogCard {
	overview: string;
	releaseDate: string;
}
