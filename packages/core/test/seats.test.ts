import { describe, expect, it } from "vitest";
import { can, seatListSchema, seatSchema, type SeatAction } from "../src/index";

const ACTIONS: SeatAction[] = [
	"post:narration",
	"post:action",
	"post:speech",
	"post:ooc",
	"invite:manage",
	"seat:recover",
	"chapter:manage",
];

describe("can (D-09, Phase 2 D-19)", () => {
	it("lets the GM narrate, write in the Conversa, manage invites, give a seat back and manage chapters, nothing else", () => {
		const allowed = ACTIONS.filter((action) => can({ role: "gm" }, action));
		expect(allowed).toEqual([
			"post:narration",
			"post:ooc",
			"invite:manage",
			"seat:recover",
			"chapter:manage",
		]);
	});

	it("lets a player post actions, speech and in the Conversa, nothing else", () => {
		const allowed = ACTIONS.filter((action) => can({ role: "player" }, action));
		expect(allowed).toEqual(["post:action", "post:speech", "post:ooc"]);
	});
});

describe("seatSchema and seatListSchema (wire version 2)", () => {
	const seat = { id: "s1", role: "player", kind: "human", displayName: "Ana", joinedAt: 1 };

	it("needs a status, active or inactive", () => {
		expect(seatSchema.safeParse({ ...seat, status: "active" }).success).toBe(true);
		expect(seatSchema.safeParse({ ...seat, status: "inactive" }).success).toBe(true);
		expect(seatSchema.safeParse(seat).success).toBe(false);
		expect(seatSchema.safeParse({ ...seat, status: "gone" }).success).toBe(false);
	});

	it("travels as a list with a revision", () => {
		const items = [{ ...seat, status: "active" }];
		expect(seatListSchema.safeParse({ revision: 0, items }).success).toBe(true);
		expect(seatListSchema.safeParse({ revision: -1, items }).success).toBe(false);
		expect(seatListSchema.safeParse({ items }).success).toBe(false);
	});
});
