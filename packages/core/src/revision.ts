/**
 * Phase 2 D-35 groundwork: the one rule that orders lists the room sends (chapters, and seats
 * from plan 02-02). The room bumps a list's revision in the same transaction as every change, so
 * a client keeps an incoming list only when its revision is higher than the one it holds. An
 * equal revision carries the same list, so it is not newer; anything is newer than nothing.
 */
export function isNewerRevision(held: number | null, incoming: number): boolean {
	return held === null || incoming > held;
}
