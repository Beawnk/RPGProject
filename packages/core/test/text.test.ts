import { describe, expect, it } from "vitest";
import { countChars, normalizeName, normalizeText } from "../src/index";

describe("normalizeText", () => {
	it("turns CRLF and lone CR into LF and trims both ends", () => {
		expect(normalizeText("  a\r\nb\rc  \n")).toBe("a\nb\nc");
	});
});

describe("countChars", () => {
	it("counts one emoji as 1", () => {
		expect("😀".length).toBe(2);
		expect(countChars("😀")).toBe(1);
	});

	it("counts a CRLF pair as 1", () => {
		expect(countChars("a\r\nb")).toBe(3);
	});

	it("ignores surrounding whitespace", () => {
		expect(countChars("  abc \n")).toBe(3);
	});
});

describe("normalizeName", () => {
	it("strips control characters", () => {
		expect(normalizeName("A\u0000n\u0007a\u007f")).toBe("Ana");
	});

	it("collapses whitespace runs into one space and trims", () => {
		expect(normalizeName("  Ana \t  Maria \n ")).toBe("Ana Maria");
	});
});
