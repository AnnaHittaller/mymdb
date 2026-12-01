import { describe, expect, it } from "vitest";
import { catalogPageOrNull } from "./catalogPage";

describe("catalogPageOrNull", () => {
	it("defaults an empty query to page 1", () => {
		expect(catalogPageOrNull(undefined)).toBe(1);
	});

	it("accepts a page inside the public cap", () => {
		expect(catalogPageOrNull("3")).toBe(3);
	});

	it("rejects a page past the public cap", () => {
		expect(catalogPageOrNull("99999")).toBeNull();
	});
});
