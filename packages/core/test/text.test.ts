import { describe, expect, it } from "vitest";
import { countChars, normalizeName, normalizeText } from "../src/index";

/** Man, woman and girl joined by U+200D: one emoji on screen, five code points. */
const FAMILY = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";

describe("normalizeText", () => {
	it("turns CRLF and lone CR into LF and trims both ends", () => {
		expect(normalizeText("  a\r\nb\rc  \n")).toBe("a\nb\nc");
	});

	it.each([
		["NUL (C0)", "\u0000"],
		["ESC (C0)", "\u001b"],
		["vertical tab (C0)", "\u000b"],
		["DEL", "\u007f"],
		["NEL (C1)", "\u0085"],
		["CSI (C1)", "\u009b"],
		["bidi embedding", "\u202a"],
		["bidi override", "\u202e"],
		["bidi isolate", "\u2066"],
		["bidi isolate end", "\u2069"],
	])("removes %s (IN-01)", (_name, char) => {
		expect(normalizeText(`a${char}b`)).toBe("ab");
		expect(normalizeText(char)).toBe("");
	});

	it("keeps tab and line feed, and leaves joined emoji whole", () => {
		expect(normalizeText("a\tb\nc")).toBe("a\tb\nc");
		expect(normalizeText(`oi ${FAMILY}`)).toBe(`oi ${FAMILY}`);
	});

	it.each(["\u200b", "\u200d", " \ufeff \n\u2060", "\ufe0f", "\u3164", "\u2800"])(
		"turns a text made only of invisible characters into nothing (IN-01)",
		(text) => {
			expect(normalizeText(text)).toBe("");
			expect(countChars(text)).toBe(0);
		},
	);

	it("trims what a removed character was hiding, so a second pass changes nothing", () => {
		const once = normalizeText("\u202e  oi \u0000");
		expect(once).toBe("oi");
		expect(normalizeText(once)).toBe(once);
	});
});

describe("countChars", () => {
	it("counts one emoji as 1", () => {
		expect("😀".length).toBe(2);
		expect(countChars("😀")).toBe(1);
	});

	it("counts the code points of a joined emoji, and nothing for a removed character", () => {
		expect(countChars(FAMILY)).toBe(5);
		expect(countChars("a\u202eb\u0000")).toBe(2);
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

	it.each([
		["zero-width space", "\u200b"],
		["bidi override", "\u202e"],
		["bidi isolate", "\u2066"],
		["byte order mark", "\ufeff"],
	])("removes %s, so two names that look the same are the same (IN-01)", (_name, char) => {
		expect(normalizeName(`An${char}a`)).toBe("Ana");
	});

	it.each([
		["a zero-width joiner", "\u200d"],
		["a variation selector", "\ufe0f"],
		["a Hangul filler", "\u3164"],
		["a combining grapheme joiner", "\u034f"],
	])("removes %s outside an emoji (IN-01)", (_name, char) => {
		expect(normalizeName(`An${char}a${char}`)).toBe("Ana");
		expect(normalizeName(`Ana 2${char}`)).toBe("Ana 2");
	});

	it.each([
		["joined", FAMILY],
		["with a skin tone", "\u{1F469}\u{1F3FD}\u200d\u{1F4BB}"],
		["with a variation selector", "\u2764\ufe0f\u200d\u{1F525}"],
		["a flag", "\u{1F3F3}\ufe0f\u200d\u{1F308}"],
		["a keycap", "1\ufe0f\u20e3"],
	])("keeps an emoji %s whole", (_name, emoji) => {
		expect(normalizeName(`Ana ${emoji}`)).toBe(`Ana ${emoji}`);
	});

	it("a second pass changes nothing", () => {
		const once = normalizeName("\u{1F469}\u200b\u200d\u{1F4BB} A\u200d\ufe0f 1\u200b\ufe0f\u20e3");
		expect(normalizeName(once)).toBe(once);
	});

	it.each(["\u200b", "\u202e\u2066", "\u200d", " \u200d \u200b", "\u3164"])(
		"turns a name made only of invisible characters into nothing",
		(name) => {
			expect(normalizeName(name)).toBe("");
		},
	);
});
