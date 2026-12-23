/** Every control character (C0, DEL, C1) except tab and line feed. */
const TEXT_CONTROLS = /(?![\t\n])\p{Cc}/gu;
/** Bidi embeddings, overrides and isolates: they can show text in another order than written. */
const BIDI_CONTROLS = /[\u202A-\u202E\u2066-\u2069]/g;
/**
 * An emoji with what holds it together (skin tone, variation selector, U+200D to the next one, as
 * in "woman technologist"; or a keycap), or else one invisible character. Replacing with "$1"
 * keeps the first and removes the second. No lookbehind: older WebKit cannot parse it.
 */
const NAME_INVISIBLE =
	/(\p{Extended_Pictographic}[\uFE0E\uFE0F\p{Emoji_Modifier}]?(?:\u200D\p{Extended_Pictographic}[\uFE0E\uFE0F\p{Emoji_Modifier}]?)*|[\d#*]\uFE0F\u20E3)|[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;
/** Nothing a person could see: spaces, the blank braille pattern and what draws nothing. */
const INVISIBLE_ONLY = /^[\s\u2800\p{Default_Ignorable_Code_Point}]*$/u;

/**
 * Turns CRLF and lone CR into LF, removes what could hide or reverse the text (IN-01) and trims
 * both ends. The trim comes last, so normalizing twice gives the same text. A text with nothing
 * visible in it becomes empty, so it cannot be sent.
 */
export function normalizeText(s: string): string {
	const text = s
		.replace(/\r\n?/g, "\n")
		.replace(TEXT_CONTROLS, "")
		.replace(BIDI_CONTROLS, "")
		.trim();
	return INVISIBLE_ONLY.test(text) ? "" : text;
}

/**
 * Counts Unicode code points of the normalized text, so one emoji counts 1 and a pasted CRLF
 * counts 1. Client counter and server validation both use this (Pitfall 10).
 */
export function countChars(s: string): number {
	return Array.from(normalizeText(s)).length;
}

/**
 * Removes control and invisible characters, except inside an emoji (IN-01: two names that look
 * the same are the same), collapses whitespace runs to one space and trims. A name with nothing visible left
 * becomes empty, which every name schema refuses.
 */
export function normalizeName(s: string): string {
	const name = s
		.replace(NAME_INVISIBLE, "$1")
		.replace(/\s+/gu, " ")
		.replace(/\p{Cc}/gu, "")
		.replace(/ {2,}/g, " ")
		.trim();
	return INVISIBLE_ONLY.test(name) ? "" : name;
}
