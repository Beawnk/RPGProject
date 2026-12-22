import { describe, expect, it } from "vitest";
import {
	dayLabel,
	formatDayMonth,
	formatDayMonthTime,
	formatFullDateTime,
	formatNameList,
	formatNumber,
	formatTime,
	nameListParts,
} from "./format";

// Timestamps built from local date parts, so the expectations hold in any device time zone.
const at = (y: number, m: number, d: number, h = 0, min = 0) =>
	new Date(y, m - 1, d, h, min).getTime();

describe("format (pt-BR, device time zone)", () => {
	it("formats the time as 14:30", () => {
		expect(formatTime(at(2026, 12, 22, 14, 30))).toBe("14:30");
		expect(formatTime(at(2026, 12, 22, 9, 5))).toBe("09:05");
	});

	it("formats day and month as '22 de dezembro'", () => {
		expect(formatDayMonth(at(2026, 12, 22, 14, 30))).toBe("22 de dezembro");
		expect(formatDayMonth(at(2027, 1, 1))).toBe("1 de janeiro");
	});

	it("formats a session line date as '12 de dezembro, 20:00'", () => {
		expect(formatDayMonthTime(at(2026, 12, 12, 20, 0))).toBe("12 de dezembro, 20:00");
		expect(formatDayMonthTime(at(2027, 1, 3, 9, 5))).toBe("3 de janeiro, 09:05");
	});

	it("formats the full date and time as '15 de dezembro de 2026, 14:32'", () => {
		expect(formatFullDateTime(at(2026, 12, 15, 14, 32))).toBe("15 de dezembro de 2026, 14:32");
	});

	it("formats numbers with a dot for thousands", () => {
		expect(formatNumber(8000)).toBe("8.000");
		expect(formatNumber(8100)).toBe("8.100");
		expect(formatNumber(12)).toBe("12");
	});

	it("labels days as Hoje, Ontem, a date, or a date with the year", () => {
		const now = at(2026, 12, 16, 10);
		expect(dayLabel(at(2026, 12, 16, 0, 0), now)).toBe("Hoje");
		expect(dayLabel(at(2026, 12, 16, 23, 59), now)).toBe("Hoje");
		expect(dayLabel(at(2026, 12, 15, 23, 59), now)).toBe("Ontem");
		expect(dayLabel(at(2026, 12, 12, 8), now)).toBe("12 de dezembro");
		expect(dayLabel(at(2025, 12, 12, 8), now)).toBe("12 de dezembro de 2025");
	});

	it("says Ontem across a month and year boundary", () => {
		expect(dayLabel(at(2026, 12, 31, 22), at(2027, 1, 1, 1))).toBe("Ontem");
	});
});

describe("name lists (pt-BR)", () => {
	it("joins one, two and more names", () => {
		expect(formatNameList(["Marina"])).toBe("Marina");
		expect(formatNameList(["Marina", "Bia"])).toBe("Marina e Bia");
		expect(formatNameList(["Marina", "Bia", "Caio"])).toBe("Marina, Bia e Caio");
	});

	it("keeps each name apart from the text around it", () => {
		expect(nameListParts(["Marina", "Bia", "Caio"])).toEqual([
			{ name: "Marina" },
			", ",
			{ name: "Bia" },
			" e ",
			{ name: "Caio" },
		]);
	});

	it("opens the list with a word that is not a name", () => {
		expect(nameListParts(["Bia"], "você")).toEqual(["você", " e ", { name: "Bia" }]);
		expect(nameListParts([], "você")).toEqual(["você"]);
	});
});
