import type { Seat, TableEvent } from "@rpg/core";
import { describe, expect, it } from "vitest";
import { buildFeedRows, hasStoryMessages, rowAuthor, type FeedRow } from "./rows";
import { isNearBottom } from "./scroll";
import { makeChapter, makeEvent } from "@/test/fixtures";

// Local date parts, so the expectations hold in any device time zone.
const at = (y: number, m: number, d: number, h = 0, min = 0) =>
	new Date(y, m - 1, d, h, min).getTime();

const seats: Seat[] = [
	{ id: "gm", role: "gm", kind: "human", displayName: "Bea", joinedAt: 1 },
	{ id: "p1", role: "player", kind: "human", displayName: "Ana", joinedAt: 2 },
];

const TABLE_LEVEL: ReadonlySet<TableEvent["type"]> = new Set(["table.created", "member.joined"]);

function event(
	seq: number,
	type: TableEvent["type"],
	seatId: string,
	createdAt: number,
	chapterNumber: number | null = TABLE_LEVEL.has(type) ? null : 1,
) {
	return makeEvent({
		seq,
		type,
		seatId,
		body: type === "narration" ? "A porta range." : "",
		createdAt,
		chapterNumber,
	});
}

/** A compact view of the rows: day labels, "start N", or the event seq. */
const view = (rows: FeedRow[]) =>
	rows.map((row) =>
		row.kind === "day"
			? row.label
			: row.kind === "chapterStart"
				? `start ${row.number}`
				: row.event.seq,
	);

describe("buildFeedRows (day dividers, D-07, D-11)", () => {
	const events: TableEvent[] = [
		event(1, "table.created", "gm", at(2026, 12, 15, 21, 0)),
		event(2, "narration", "gm", at(2026, 12, 15, 23, 59)),
		event(3, "action", "p1", at(2026, 12, 16, 0, 1)),
	];

	it("puts a day row before the first event and whenever the local day changes", () => {
		const rows = buildFeedRows(events, seats, [], at(2026, 12, 16, 10));
		expect(view(rows)).toEqual(["Ontem", 1, "start 1", 2, "Hoje", 3]);
	});

	it("uses dates for older days, with the year when it is not the current year", () => {
		const rows = buildFeedRows(
			[
				event(1, "table.created", "gm", at(2025, 12, 10)),
				event(2, "narration", "gm", at(2026, 12, 12)),
			],
			seats,
			[],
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
			[],
			at(2026, 12, 16, 10),
		);
		const names = rows.flatMap((row) => (row.kind === "event" ? [row.authorName] : []));
		expect(names).toEqual(["Bea Mestra", "Bea Mestra", "Ana", "Alguém"]);
	});

	it("gives every row a unique key and returns nothing for an empty feed", () => {
		const rows = buildFeedRows(events, seats, [], at(2026, 12, 16, 10));
		expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
		expect(buildFeedRows([], seats, [], at(2026, 12, 16))).toEqual([]);
	});
});

describe("buildFeedRows (session lines, FEED-06)", () => {
	const day = at(2026, 12, 12, 20);

	it("anchors the start line on chapter.opened, which never becomes a row", () => {
		const rows = buildFeedRows(
			[
				event(1, "table.created", "gm", day),
				event(2, "chapter.opened", "gm", day + 1),
				event(3, "narration", "gm", day + 2),
			],
			seats,
			[makeChapter({ number: 1, openedAt: day + 1 })],
			day,
		);
		expect(view(rows)).toEqual(["Hoje", 1, "start 1", 3]);
		const start = rows.find((row) => row.kind === "chapterStart");
		expect(start).toMatchObject({ openedAt: day + 1, seatId: "gm" });
	});

	it("anchors a migrated Sessão 1 (no chapter.opened) on its first story message", () => {
		const rows = buildFeedRows(
			[
				event(1, "table.created", "gm", day),
				event(2, "member.joined", "p1", day + 1),
				event(3, "narration", "gm", day + 2),
				event(4, "action", "p1", day + 3),
				event(5, "chapter.closed", "gm", day + 3),
			],
			seats,
			[makeChapter({ number: 1, openedAt: day + 2, closedAt: day + 3 })],
			day,
		);
		expect(view(rows)).toEqual(["Hoje", 1, 2, "start 1", 3, 4, 5]);
	});

	it("starts every session once, the end line stays at its seq, and the next session starts after", () => {
		const rows = buildFeedRows(
			[
				event(1, "chapter.opened", "gm", day, 1),
				event(2, "narration", "gm", day + 1, 1),
				event(3, "chapter.closed", "gm", day + 2, 1),
				event(4, "chapter.opened", "gm", day + 2, 2),
				event(5, "speech", "p1", day + 3, 2),
			],
			seats,
			[],
			day,
		);
		expect(view(rows)).toEqual(["Hoje", "start 1", 2, 3, "start 2", 5]);
	});

	it("takes the time from the anchor event when the chapter list does not know the session yet", () => {
		const rows = buildFeedRows([event(1, "chapter.opened", "gm", day + 7)], seats, [], day);
		expect(rows.find((row) => row.kind === "chapterStart")).toMatchObject({ openedAt: day + 7 });
	});

	it("gives the author of each row to the follow-scroll (null for a day divider)", () => {
		const rows = buildFeedRows(
			[event(1, "chapter.opened", "gm", day), event(2, "action", "p1", day + 1)],
			seats,
			[],
			day,
		);
		expect(rows.map(rowAuthor)).toEqual([null, "gm", "p1"]);
	});
});

describe("hasStoryMessages", () => {
	it("is false with only system lines", () => {
		expect(
			hasStoryMessages([event(1, "table.created", "gm", 1), event(2, "member.joined", "p1", 2)], 1),
		).toBe(false);
	});

	it.each(["narration", "action", "speech"] as const)(
		"is true with a %s in the session",
		(type) => {
			expect(
				hasStoryMessages([event(1, "table.created", "gm", 1), event(2, type, "p1", 2)], 1),
			).toBe(true);
		},
	);

	it("only counts messages of the given session", () => {
		expect(hasStoryMessages([event(1, "narration", "gm", 1, 1)], 2)).toBe(false);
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
