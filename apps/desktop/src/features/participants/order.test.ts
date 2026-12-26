import type { Seat } from "@rpg/core";
import { describe, expect, it } from "vitest";
import { makeSeat } from "@/test/fixtures";
import { countOnline, groupSeats } from "./order";

const seat = (
	id: string,
	displayName: string,
	joinedAt: number,
	role: Seat["role"] = "player",
): Seat => makeSeat({ id, role, displayName, joinedAt });

// Shuffled on purpose, and neither the names nor the ids tell the order of arrival.
const seats: Seat[] = [
	seat("p4", "Bruno", 50),
	seat("p1", "Caio", 30),
	seat("gm", "Bea", 10, "gm"),
	seat("p3", "Ágata", 20),
	seat("p2", "ana", 40),
];

describe("groupSeats (D-14)", () => {
	it("puts the GM apart and lists players by arrival, whoever is online", () => {
		const { gm, players } = groupSeats(seats, ["gm", "p4", "p2"], "p2");
		expect(gm).toEqual({ id: "gm", displayName: "Bea", role: "gm", online: true, isMe: false });
		expect(players.map((p) => p.displayName)).toEqual(["Ágata", "Caio", "ana", "Bruno"]);
		expect(players.map((p) => p.online)).toEqual([false, false, true, true]);
	});

	it("moves nobody when somebody goes offline", () => {
		const before = groupSeats(seats, ["p1", "p2", "p3", "p4"], null).players;
		const after = groupSeats(seats, ["p1", "p2", "p4"], null).players;
		expect(after.map((p) => p.id)).toEqual(before.map((p) => p.id));
		expect(after).toEqual(before.map((p) => (p.id === "p3" ? { ...p, online: false } : p)));
	});

	it("marks the own seat", () => {
		const { gm, players } = groupSeats(seats, [], "p1");
		expect(gm?.isMe).toBe(false);
		expect(players.find((p) => p.isMe)?.id).toBe("p1");
	});

	it("leaves out an inactive seat, even one the presence still names (Phase 2 D-23)", () => {
		const left = makeSeat({
			id: "old",
			role: "player",
			displayName: "Ana",
			joinedAt: 25,
			status: "inactive",
		});
		const { gm, players } = groupSeats([...seats, left], ["gm", "old"], "p1");
		expect(gm?.id).toBe("gm");
		expect(players.map((p) => p.id)).toEqual(["p3", "p1", "p2", "p4"]);
	});

	it("handles a table with only the GM", () => {
		expect(groupSeats([seat("gm", "Bea", 1, "gm")], ["gm"], "gm")).toEqual({
			gm: { id: "gm", displayName: "Bea", role: "gm", online: true, isMe: true },
			players: [],
		});
	});
});

describe("countOnline", () => {
	it("counts only known seats that are online", () => {
		expect(countOnline(seats, ["gm", "p1", "ghost"])).toBe(2);
		expect(countOnline(seats, [])).toBe(0);
	});

	it("does not count an inactive seat (Phase 2 D-23)", () => {
		const left = makeSeat({ id: "old", role: "player", displayName: "Ana", status: "inactive" });
		expect(countOnline([...seats, left], ["gm", "old"])).toBe(1);
	});
});
