import type { Seat } from "@rpg/core";
import { describe, expect, it } from "vitest";
import { makeSeat } from "@/test/fixtures";
import { avatarTone, byArrival } from "./avatarTone";

const gm = makeSeat({ id: "gm", role: "gm", joinedAt: 10 });

/** A player who sat down at `joinedAt`. */
const player = (id: string, joinedAt: number, status: Seat["status"] = "active"): Seat =>
	makeSeat({ id, role: "player", displayName: id, joinedAt, status });

const tones = (seats: Seat[], ids: string[]) => ids.map((id) => avatarTone(seats, id));

describe("byArrival (D-14)", () => {
	it("orders by the moment each one sat down, whatever the order of the input", () => {
		const shuffled = [player("c", 30), player("a", 10), player("b", 20)];
		expect([...shuffled].sort(byArrival).map((seat) => seat.id)).toEqual(["a", "b", "c"]);
	});

	it("breaks a tie by id compared as plain text, the same on every computer", () => {
		const tied = [player("b", 5), player("a", 5), player("B", 5), player("a10", 5)];
		expect([...tied, player("a9", 5)].sort(byArrival).map((seat) => seat.id)).toEqual([
			"B",
			"a",
			"a10",
			"a9",
			"b",
		]);
	});

	it("says two seats are equal only when they are the same seat", () => {
		expect(byArrival(player("a", 5), player("a", 5))).toBe(0);
		expect(byArrival(player("a", 5), player("b", 5))).toBeLessThan(0);
		expect(byArrival(player("b", 5), player("a", 5))).toBeGreaterThan(0);
	});
});

describe("avatarTone (D-14)", () => {
	// Shuffled, and with the GM arriving in the middle: neither may change a color.
	const table = [
		player("p3", 13),
		player("p6", 16),
		player("p1", 1),
		gm,
		player("p7", 17),
		player("p4", 14),
		player("p2", 12),
		player("p5", 15),
	];

	it("the GM is 1, the players take 2 to 7 by arrival and the seventh starts again at 2", () => {
		expect(tones(table, ["gm", "p1", "p2", "p3", "p4", "p5", "p6", "p7"])).toEqual([
			1, 2, 3, 4, 5, 6, 7, 2,
		]);
	});

	it("a tie goes by id", () => {
		expect(tones([player("z", 5), player("y", 5), gm], ["y", "z"])).toEqual([2, 3]);
	});

	it("a seat that left still counts, and nobody changes color when it comes back or another enters", () => {
		const a = player("a", 1);
		const c = player("c", 3);
		const before = [c, gm, player("b", 2, "inactive"), a];
		expect(tones(before, ["a", "b", "c"])).toEqual([2, 3, 4]);

		const back = [player("d", 4), c, player("b", 2), a, gm];
		expect(tones(back, ["a", "b", "c", "d"])).toEqual([2, 3, 4, 5]);
	});

	it("an unknown seat or an empty list gives 2", () => {
		expect(avatarTone(table, "ghost")).toBe(2);
		expect(avatarTone([], "p1")).toBe(2);
	});
});
