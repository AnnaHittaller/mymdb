/** Public catalog lists accept this many pages. A higher number would be its own crawl. */
export const MAX_PUBLIC_CATALOG_PAGE = 20;

export function catalogPageOrNull(value: unknown): number | null {
	const parsed = Number(value);
	const page = Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 1;
	if (page > MAX_PUBLIC_CATALOG_PAGE) return null;
	return page;
}
