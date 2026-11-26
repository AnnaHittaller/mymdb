const METADATA_KEYS = [
	"username",
	"email",
	"theme",
	"locale",
	"catalogPrefs",
	"triggerWarningPrefs",
	"schemaVersion",
	"uid",
] as const;

export const LIBRARY_REWRITE_REFUSED =
	"Refusing to save the profile because the saved library could not be read in full";

function sameJson(left: unknown, right: unknown): boolean {
	return JSON.stringify(left) === JSON.stringify(right);
}

/** True when a read of `movies` dropped rows or the field is not an array. */
export function savedMoviesWereDropped(existing: unknown, parsedMovieCount: number): boolean {
	if (!existing || typeof existing !== "object") return false;
	const movies = (existing as { movies?: unknown }).movies;
	if (movies === undefined) return false;
	if (!Array.isArray(movies)) return true;
	return movies.length !== parsedMovieCount;
}

/**
 * When movies and lists are unchanged, returns only the metadata fields that differ.
 * Returns null when the library itself changed and the caller must write the whole document.
 */
export function metadataOnlyPatch(
	previousSerialized: Record<string, unknown>,
	nextSerialized: Record<string, unknown>,
): Record<string, unknown> | null {
	if (!sameJson(previousSerialized.movies, nextSerialized.movies)) return null;
	if (!sameJson(previousSerialized.lists, nextSerialized.lists)) return null;
	const patch: Record<string, unknown> = {};
	for (const key of METADATA_KEYS) {
		if (!sameJson(previousSerialized[key], nextSerialized[key])) {
			patch[key] = nextSerialized[key];
		}
	}
	return patch;
}
