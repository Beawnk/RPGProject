/**
 * UI-SPEC "Rolagem": the reader counts as "at the end" when within `threshold` px of it, so a
 * new message keeps following; further up, the position stays and "Novas mensagens" appears.
 */
export function isNearBottom(
	scrollTop: number,
	clientHeight: number,
	scrollHeight: number,
	threshold = 80,
): boolean {
	return scrollHeight - clientHeight - scrollTop <= threshold;
}
