/** Turns CRLF and lone CR into LF and trims both ends. */
export function normalizeText(s: string): string {
	return s.replace(/\r\n?/g, "\n").trim();
}

/**
 * Counts Unicode code points of the normalized text, so one emoji counts 1 and a pasted CRLF
 * counts 1. Client counter and server validation both use this (Pitfall 10).
 */
export function countChars(s: string): number {
	return Array.from(normalizeText(s)).length;
}

/** Removes control characters, collapses whitespace runs to one space and trims. */
export function normalizeName(s: string): string {
	return s
		.replace(/\s+/gu, " ")
		.replace(/\p{Cc}/gu, "")
		.replace(/ {2,}/g, " ")
		.trim();
}
