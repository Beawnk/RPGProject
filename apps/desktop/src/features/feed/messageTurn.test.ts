import { describe, expect, it } from "vitest";
import { keptTurn, turnTarget, type TurnKind } from "./messageTurn";

const row = (key: string, ...kinds: TurnKind[]) => ({ key, kinds });
const rows = [
	row("a", "reply", "copy"),
	row("b", "quote", "reply", "copy", "edit"),
	row("c", "view"),
	row("d", "reply", "copy"),
];

describe("turnTarget (Phase 2.1 UI-SPEC 'Teclado')", () => {
	it.each([
		["ArrowUp", "d", "reply", "c", "view"],
		["ArrowDown", "a", "copy", "b", "copy"],
		["ArrowUp", "b", "edit", "a", "reply"],
		["Home", "d", "copy", "a", "copy"],
		["End", "a", "edit", "d", "reply"],
	] as const)("%s from %s on '%s' goes to %s on '%s'", (key, from, kind, to, found) => {
		expect(turnTarget(rows, from, kind, key)).toEqual({ key: to, kind: found });
	});

	it.each([
		["ArrowUp", "a"],
		["ArrowDown", "d"],
		["Home", "a"],
		["End", "d"],
	])("%s from %s goes nowhere, so the browser scrolls as usual", (key, from) => {
		expect(turnTarget(rows, from, "reply", key)).toBeNull();
	});

	it("any other key, or a row that is not there, is left alone", () => {
		expect(turnTarget(rows, "b", "reply", "Enter")).toBeNull();
		expect(turnTarget(rows, "b", "reply", "ArrowLeft")).toBeNull();
		expect(turnTarget(rows, "z", "reply", "ArrowUp")).toBeNull();
	});
});

describe("keptTurn", () => {
	const keys = ["a", "b", "c"];

	it("starts at the last row with a button", () => {
		expect(keptTurn(keys, null, null, false)).toBe("c");
		expect(keptTurn([], null, null, false)).toBeNull();
	});

	it("stays where it is while nothing new arrives", () => {
		expect(keptTurn(keys, "a", "c", false)).toBe("a");
	});

	it("goes to a new message, unless the focus is in the list", () => {
		expect(keptTurn([...keys, "d"], "a", "c", false)).toBe("d");
		expect(keptTurn([...keys, "d"], "a", "c", true)).toBe("a");
	});

	it("goes to the last when its message leaves the window or loses its buttons", () => {
		expect(keptTurn(["b", "c"], "a", "c", true)).toBe("c");
	});
});
