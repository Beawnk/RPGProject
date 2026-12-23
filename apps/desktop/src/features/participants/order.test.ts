import type { Seat } from "@rpg/core";
import { describe, expect, it } from "vitest";
import { makeSeat } from "@/test/fixtures";
import { countOnline, groupSeats } from "./order";

const seat = (id: string, displayName: string, role: Seat["role"] = "player"): Seat =>
	makeSeat({ id, role, displayName });

const seats: Seat[] = [
	seat("gm", "Bea", "gm"),
	seat("p1", "Caio"),
	seat("p2", "ana"),
	seat("p3", "Ágata"),
	seat("p4", "Bruno"),
];

describe("groupSeats (D-15)", () => {
	it("puts the GM apart and lists players online first, then by name", () => {
		const { gm, players } = groupSeats(seats, ["gm", "p4", "p1"], "p2");
		expect(gm).toEqual({ id: "gm", displayName: "Bea", role: "gm", online: true, isMe: false });
		expect(players.map((p) => p.displayName)).toEqual(["Bruno", "Caio", "Ágata", "ana"]);
		expect(players.map((p) => p.online)).toEqual([true, true, false, false]);
	});

	it("sorts names with pt-BR collation, ignoring accents and case", () => {
		const { players } = groupSeats(seats, [], null);
		expect(players.map((p) => p.displayName)).toEqual(["Ágata", "ana", "Bruno", "Caio"]);
	});

	it("marks the own seat", () => {
		const { gm, players } = groupSeats(seats, [], "p1");
		expect(gm?.isMe).toBe(false);
		expect(players.find((p) => p.isMe)?.id).toBe("p1");
	});

	it("leaves out an inactive seat, even one the presence still names (Phase 2 D-23)", () => {
		const left = makeSeat({ id: "old", role: "player", displayName: "Ana", status: "inactive" });
		const { gm, players } = groupSeats([...seats, left], ["gm", "old"], "p1");
		expect(gm?.id).toBe("gm");
		expect(players.map((p) => p.id)).toEqual(["p3", "p2", "p4", "p1"]);
	});

	it("handles a table with only the GM", () => {
		expect(groupSeats([seat("gm", "Bea", "gm")], ["gm"], "gm")).toEqual({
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
