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
 * already has as part of the name is skipped. Inactive seats count too, because their old
 * messages still show the name.
 */
export function withDistinctNames(seats: readonly Seat[]): Seat[] {
	const looks = seats.map((seat) => lookOf(seat.displayName));
	const taken = new Set(looks);
	const lastNumber = new Map<string, number>();
	return seats.map((seat, index) => {
		const look = looks[index]!;
		if (looks.indexOf(look) === looks.lastIndexOf(look)) return seat;
		let number = lastNumber.get(look) ?? 0;
		do number += 1;
		while (taken.has(`${look} (${number})`));
		lastNumber.set(look, number);
		return { ...seat, displayName: `${seat.displayName} (${number})` };
	});
}

/** "Ana (2)" in two parts, "Ana" and " (2)", so a long name can be cut without its number. */
export function splitNumber(name: string): { base: string; number: string } {
	const number = / \(\d+\)$/.exec(name)?.[0] ?? "";
	return { base: name.slice(0, name.length - number.length), number };
}
