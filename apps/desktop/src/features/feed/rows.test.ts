import type { Seat, TableEvent } from "@rpg/core";
import { describe, expect, it } from "vitest";
import { buildFeedRows, hasStoryMessages } from "./rows";
import { isNearBottom } from "./scroll";

// Local date parts, so the expectations hold in any device time zone.
const at = (y: number, m: number, d: number, h = 0, min = 0) =>
	new Date(y, m - 1, d, h, min).getTime();

const seats: Seat[] = [
	{ id: "gm", role: "gm", kind: "human", displayName: "Bea", joinedAt: 1 },
	{ id: "p1", role: "player", kind: "human", displayName: "Ana", joinedAt: 2 },
];

function event(seq: number, type: TableEvent["type"], seatId: string, createdAt: number) {
	return { seq, type, seatId, body: type === "narration" ? "A porta range." : "", createdAt };
}

describe("buildFeedRows (day dividers, D-07, D-11)", () => {
	const events: TableEvent[] = [
		event(1, "table.created", "gm", at(2026, 12, 15, 21, 0)),
		event(2, "narration", "gm", at(2026, 12, 15, 23, 59)),
		event(3, "action", "p1", at(2026, 12, 16, 0, 1)),
	];

	it("puts a day row before the first event and whenever the local day changes", () => {
		const rows = buildFeedRows(events, seats, at(2026, 12, 16, 10));
		expect(rows.map((row) => (row.kind === "day" ? row.label : row.event.seq))).toEqual([
			"Ontem",
			1,
			2,
			"Hoje",
			3,
		]);
	});

	it("uses dates for older days, with the year when it is not the current year", () => {
		const rows = buildFeedRows(
			[
				event(1, "table.created", "gm", at(2025, 12, 10)),
				event(2, "narration", "gm", at(2026, 12, 12)),
			],
			seats,
			at(2026, 12, 16),
		);
		const labels = rows.filter((row) => row.kind === "day").map((row) => row.label);
		expect(labels).toEqual(["10 de dezembro de 2025", "12 de dezembro"]);
	});

	it("names every author by the seat's current display name, 'Alguém' when the seat is gone", () => {
		const renamed = [{ ...seats[0]!, displayName: "Bea Mestra" }, seats[1]!];
		const rows = buildFeedRows(
			[...events, event(4, "speech", "gone", at(2026, 12, 16, 1))],
			renamed,
			at(2026, 12, 16, 10),
		);
		const names = rows.flatMap((row) => (row.kind === "event" ? [row.authorName] : []));
		expect(names).toEqual(["Bea Mestra", "Bea Mestra", "Ana", "Alguém"]);
	});

	it("gives every row a unique key and returns nothing for an empty feed", () => {
		const rows = buildFeedRows(events, seats, at(2026, 12, 16, 10));
		expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
		expect(buildFeedRows([], seats, at(2026, 12, 16))).toEqual([]);
	});
});

describe("hasStoryMessages", () => {
	it("is false with only system lines", () => {
		expect(
			hasStoryMessages([event(1, "table.created", "gm", 1), event(2, "member.joined", "p1", 2)]),
		).toBe(false);
	});

	it.each(["narration", "action", "speech"] as const)("is true with a %s", (type) => {
		expect(hasStoryMessages([event(1, "table.created", "gm", 1), event(2, type, "p1", 2)])).toBe(
			true,
		);
	});
});

describe("isNearBottom (80px threshold)", () => {
	it("is true at 80px from the end and false at 81px", () => {
		// scrollHeight 1000, clientHeight 400: the end is scrollTop 600.
		expect(isNearBottom(600, 400, 1000)).toBe(true);
		expect(isNearBottom(520, 400, 1000)).toBe(true);
		expect(isNearBottom(519, 400, 1000)).toBe(false);
	});

	it("is true when the content is shorter than the column", () => {
		expect(isNearBottom(0, 400, 300)).toBe(true);
	});
});
