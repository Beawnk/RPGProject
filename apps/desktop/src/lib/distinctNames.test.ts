import { describe, expect, it } from "vitest";
import { makeSeat } from "@/test/fixtures";
import { splitNumber, withDistinctNames } from "./distinctNames";

const numbered = (...names: string[]) =>
	withDistinctNames(names.map((displayName, i) => makeSeat({ id: `s${i}`, displayName }))).map(
		(seat) => seat.displayName,
	);

describe("withDistinctNames (WR-04)", () => {
	it("leaves names that are already different alone", () => {
		const seats = [makeSeat(), makeSeat({ id: "ana", displayName: "Ana" })];
		expect(withDistinctNames(seats)).toEqual(seats);
		expect(numbered("José", "Jose")).toEqual(["José", "Jose"]);
	});

	it("numbers repeated names in the order given", () => {
		expect(numbered("Ana", "Bia", "Ana", "Ana")).toEqual(["Ana (1)", "Bia", "Ana (2)", "Ana (3)"]);
	});

	it("counts the GM and who left, whose old messages still show the name", () => {
		const seats = withDistinctNames([
			makeSeat({ displayName: "Ana" }),
			makeSeat({ id: "old", role: "player", displayName: "Ana", status: "inactive" }),
		]);
		expect(seats.map((seat) => seat.displayName)).toEqual(["Ana (1)", "Ana (2)"]);
	});

	it.each([
		["case", "ana"],
		["a zero-width joiner", "Ana\u200D"],
		["a variation selector", "Ana\uFE0F"],
		["full-width letters", "Ａｎａ"],
	])("a name that differs only by %s is numbered too", (_what, other) => {
		expect(numbered("Ana", other)).toEqual(["Ana (1)", `${other} (2)`]);
	});

	it("never gives a number somebody already has as a name", () => {
		expect(numbered("Ana (1)", "Ana", "Ana")).toEqual(["Ana (1)", "Ana (2)", "Ana (3)"]);
	});
});

describe("splitNumber", () => {
	it.each([
		["Ana (2)", "Ana", " (2)"],
		["Ana", "Ana", ""],
		["Ana (irmã)", "Ana (irmã)", ""],
	])("%s", (name, base, number) => {
		expect(splitNumber(name)).toEqual({ base, number });
	});
});
