import type { Seat } from "@rpg/core";

/** The number of an avatar color: `--avatar-1` to `--avatar-7` (index.css). */
export type AvatarTone = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** The GM's color, and how many are left for the players. */
const GM_TONE = 1;
const PLAYER_TONES = 6;

/**
 * D-14: the order of arrival at the table. The list of participants and the colors both follow
 * it, so they cannot diverge. A tie goes by id compared as plain text, never by the rules of a
 * language: every computer must get the same order.
 */
export function byArrival(
	a: Pick<Seat, "id" | "joinedAt">,
	b: Pick<Seat, "id" | "joinedAt">,
): number {
	if (a.joinedAt !== b.joinedAt) return a.joinedAt - b.joinedAt;
	if (a.id === b.id) return 0;
	return a.id < b.id ? -1 : 1;
}

/**
 * D-14: the color of a seat. The GM is always 1 and the players take 2 to 7 by arrival, then
 * start again at 2. It takes every seat, the inactive ones too: somebody who left still holds
 * their place, so nobody changes color when another enters, leaves or goes offline, and
 * everybody sees the same color. A seat the list does not have (yet) gets 2.
 *
 * Ex.: GM → 1, 1st player → 2, 6th → 7, 7th → 2.
 */
export function avatarTone(seats: readonly Seat[], seatId: string): AvatarTone {
	if (seats.find((seat) => seat.id === seatId)?.role === "gm") return GM_TONE;
	const position = seats
		.filter((seat) => seat.role === "player")
		.sort(byArrival)
		.findIndex((seat) => seat.id === seatId);
	// The remainder of 0 to 5 over GM_TONE + 1 is 2 to 7, which the type cannot see.
	return (GM_TONE + 1 + (Math.max(position, 0) % PLAYER_TONES)) as AvatarTone;
}
