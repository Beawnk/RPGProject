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

	describe("with inactive seats, whose old messages still show the name", () => {
		const ana = (id: string, status: "active" | "inactive") =>
			makeSeat({ id, role: "player", displayName: "Ana", status });
		const names = (...seats: ReturnType<typeof makeSeat>[]) =>
			withDistinctNames(seats).map((seat) => seat.displayName);

		it("the only active one has no number, whoever joined first (a recovered seat, D-23)", () => {
			expect(names(ana("a", "active"), ana("b", "inactive"))).toEqual(["Ana", "Ana (2)"]);
			expect(names(ana("a", "inactive"), ana("b", "active"))).toEqual(["Ana (2)", "Ana"]);
			expect(names(ana("a", "inactive"), ana("b", "active"), ana("c", "inactive"))).toEqual([
				"Ana (2)",
				"Ana",
				"Ana (3)",
			]);
		});

		it("two active ones are told apart, and take the first numbers", () => {
			expect(names(ana("a", "inactive"), ana("b", "active"), ana("c", "active"))).toEqual([
				"Ana (3)",
				"Ana (1)",
				"Ana (2)",
			]);
		});

		it("nobody active: the old ones are still told apart", () => {
			expect(names(ana("a", "inactive"), ana("b", "inactive"))).toEqual(["Ana (1)", "Ana (2)"]);
			expect(names(ana("a", "inactive"))).toEqual(["Ana"]);
		});

		it("an old one never takes a number somebody already has as a name", () => {
			const other = makeSeat({ id: "x", displayName: "Ana (2)" });
			expect(names(other, ana("a", "active"), ana("b", "inactive"))).toEqual([
				"Ana (2)",
				"Ana",
				"Ana (3)",
			]);
		});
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
