import { describe, expect, it } from "vitest";
import { can, type SeatAction } from "../src/index";

const ACTIONS: SeatAction[] = ["post:narration", "post:action", "post:speech", "invite:manage"];

describe("can (D-09)", () => {
	it("lets the GM narrate and manage invites, nothing else", () => {
		const allowed = ACTIONS.filter((action) => can({ role: "gm" }, action));
		expect(allowed).toEqual(["post:narration", "invite:manage"]);
	});

	it("lets a player post actions and speech, nothing else", () => {
		const allowed = ACTIONS.filter((action) => can({ role: "player" }, action));
		expect(allowed).toEqual(["post:action", "post:speech"]);
	});
});
