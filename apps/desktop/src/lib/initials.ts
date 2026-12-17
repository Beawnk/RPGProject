/**
 * Avatar initials (UI-SPEC: up to 2 letters). Two or more words: the first letter of the first
 * two words ("Ana Clara" → "AC"). One word: its first two letters ("Ana" → "AN"). Letters are
 * taken by code point, so an emoji or an accented letter is never split in half.
 */
export function initials(name: string): string {
	const words = name.trim().split(/\s+/).filter(Boolean);
	const first = words[0];
	if (first === undefined) return "";
	const letters =
		words.length >= 2
			? [Array.from(first)[0], Array.from(words[1] ?? "")[0]]
			: Array.from(first).slice(0, 2);
	return letters.join("").toLocaleUpperCase("pt-BR");
}
