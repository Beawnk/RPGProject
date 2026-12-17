/**
 * Writes text to the clipboard. Returns false instead of throwing when the API is missing or
 * refuses (RESEARCH A2: the installed app's origin may not count as a secure context), so the
 * caller can fall back to "select the text and use Ctrl+C".
 */
export async function copyText(text: string): Promise<boolean> {
	try {
		if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return false;
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		return false;
	}
}
