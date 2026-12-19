import type { MediaType } from "~/types/catalog";
import { formatDetailYear } from "./formatDetailFacts";

export type CatalogYearInput = {
	mediaType: MediaType;
	releaseDate?: string | null;
	releaseYear?: number | null;
	lastAirDate?: string | null;
	lastAirYear?: number | null;
	status?: string | null;
};

function yearFromDate(date: string | null | undefined): number | null {
	const label = formatDetailYear(date);
	if (!label) return null;
	const year = Number.parseInt(label, 10);
	return Number.isFinite(year) ? year : null;
}

function isTvEnded(status: string | null | undefined): boolean {
	return status === "Ended" || status === "Canceled";
}

export function formatCatalogYearLabel(input: CatalogYearInput): string {
	const firstYear = input.releaseYear ?? yearFromDate(input.releaseDate);
	if (firstYear == null) return "";

	if (input.mediaType === "movie") {
		return String(firstYear);
	}

	const lastYear = input.lastAirYear ?? yearFromDate(input.lastAirDate);
	if (lastYear == null || lastYear === firstYear) {
		return String(firstYear);
	}

	if (isTvEnded(input.status)) {
		return `${firstYear}–${lastYear}`;
	}

	return `${firstYear}–`;
}