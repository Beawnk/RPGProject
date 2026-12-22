/** Every control character (C0, DEL, C1) except tab and line feed. */
const TEXT_CONTROLS = /(?![\t\n])\p{Cc}/gu;
/** Bidi embeddings, overrides and isolates: they can show text in another order than written. */
const BIDI_CONTROLS = /[\u202A-\u202E\u2066-\u2069]/g;
/** Invisible format characters except U+200D, which joins emoji ("woman technologist"). */
const NAME_FORMAT = /(?!\u200D)\p{Cf}/gu;
/** Nothing a person could see: only spaces and characters that draw nothing. */
const INVISIBLE_ONLY = /^[\s\p{Default_Ignorable_Code_Point}]*$/u;

/**
 * Turns CRLF and lone CR into LF, removes what could hide or reverse the text (IN-01) and trims
 * both ends. The trim comes last, so normalizing twice gives the same text.
 */
export function normalizeText(s: string): string {
	return s.replace(/\r\n?/g, "\n").replace(TEXT_CONTROLS, "").replace(BIDI_CONTROLS, "").trim();
}

/**
 * Counts Unicode code points of the normalized text, so one emoji counts 1 and a pasted CRLF
 * counts 1. Client counter and server validation both use this (Pitfall 10).
 */
export function countChars(s: string): number {
	return Array.from(normalizeText(s)).length;
}

/**
 * Removes control and invisible format characters (IN-01: two names that look the same are the
 * same), collapses whitespace runs to one space and trims. A name with nothing visible left
 * becomes empty, which every name schema refuses.
 */
export function normalizeName(s: string): string {
	const name = s
		.replace(NAME_FORMAT, "")
		.replace(/\s+/gu, " ")
		.replace(/\p{Cc}/gu, "")
		.replace(/ {2,}/g, " ")
		.trim();
	return INVISIBLE_ONLY.test(name) ? "" : name;
}
