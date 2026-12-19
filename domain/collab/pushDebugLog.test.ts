import { describe, expect, it } from "vitest";
import { parsePushPayloadText } from "./pushDebugLog";

describe("parsePushPayloadText", () => {
	it("parses JSON push text", () => {
		expect(parsePushPayloadText('{"data":{"title":"«Horror»"}}')).toEqual({
			json: { data: { title: "«Horror»" } },
			parseError: "",
		});
	});

	it("keeps the parse error for non-JSON text", () => {
		const parsed = parsePushPayloadText("not-json");
		expect(parsed.json).toBeUndefined();
		expect(parsed.parseError.length).toBeGreaterThan(0);
	});
});
