import type { Seat } from "@rpg/core";

/** What two names that look the same have in common: no case, no invisible characters. */
function lookOf(name: string): string {
	return name
		.normalize("NFKC")
		.replace(/\p{Default_Ignorable_Code_Point}/gu, "")
		.toLocaleLowerCase("pt-BR");
}

/**
 * WR-04: two people of a table can have the same name, and a whisper must not go to the wrong
 * one. Seats whose names look the same get a number, in the order given (the room sends them by
 * order of joining, the same for everybody): "Ana (1)" and "Ana (2)". A number that somebody
 * already has as part of the name is skipped.
 *
 * Inactive seats only name their old messages, so they are numbered after the active ones, and
 * the only active "Ana" stays "Ana": who gets their seat back by a code (Phase 2 D-23) does not
 * carry a number because of the seat they left.
 */
export function withDistinctNames(seats: readonly Seat[]): Seat[] {
	const looks = seats.map((seat) => lookOf(seat.displayName));
	const taken = new Set(looks);
	const names = seats.map((seat) => seat.displayName);

	for (const look of taken) {
		const same = [...seats.keys()].filter((index) => looks[index] === look);
		if (same.length === 1) continue;
		const active = same.filter((index) => seats[index]!.status === "active");
		const inactive = same.filter((index) => seats[index]!.status !== "active");
		const onlyActive = active.length === 1;
		// The only active one is the first, without showing it: the others start at 2.
		let number = onlyActive ? 1 : 0;
		for (const index of onlyActive ? inactive : [...active, ...inactive]) {
			do number += 1;
			while (taken.has(`${look} (${number})`));
			names[index] = `${names[index]} (${number})`;
		}
	}
	return seats.map((seat, index) => ({ ...seat, displayName: names[index]! }));
}

/** "Ana (2)" in two parts, "Ana" and " (2)", so a long name can be cut without its number. */
export function splitNumber(name: string): { base: string; number: string } {
	const number = / \(\d+\)$/.exec(name)?.[0] ?? "";
	return { base: name.slice(0, name.length - number.length), number };
}
