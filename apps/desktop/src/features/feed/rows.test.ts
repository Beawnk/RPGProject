import type { Seat, TableEvent } from "@rpg/core";
import { describe, expect, it } from "vitest";
import {
	buildFeedRows,
	hasConversationMessages,
	hasStoryMessages,
	rowAuthor,
	type FeedRow,
} from "./rows";
import { isNearBottom } from "./scroll";
import { makeChapter, makeEvent, makePage, makeSeat } from "@/test/fixtures";

// Local date parts, so the expectations hold in any device time zone.
const at = (y: number, m: number, d: number, h = 0, min = 0) =>
	new Date(y, m - 1, d, h, min).getTime();

const seats: Seat[] = [
	makeSeat(),
	makeSeat({ id: "p1", role: "player", displayName: "Ana", joinedAt: 2 }),
];

function event(
	seq: number,
	type: TableEvent["type"],
	seatId: string,
	createdAt: number,
	chapterNumber = 1,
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

describe("buildFeedRows (day dividers, D-07)", () => {
	const chapter = makeChapter({ number: 1, openedAt: at(2026, 12, 15, 21, 0) });
	const events: TableEvent[] = [
		event(2, "narration", "gm", at(2026, 12, 15, 23, 59)),
		event(3, "action", "p1", at(2026, 12, 16, 0, 1)),
	];

	it("starts with the session line, then a day row before the first event and on each new day", () => {
		const rows = buildFeedRows(makePage(events), chapter, seats, at(2026, 12, 16, 10));
		expect(view(rows)).toEqual(["start 1", "Ontem", 2, "Hoje", 3]);
	});

	it("uses dates for older days, with the year when it is not the current year", () => {
		const rows = buildFeedRows(
			makePage([
				event(1, "narration", "gm", at(2025, 12, 10)),
				event(2, "narration", "gm", at(2026, 12, 12)),
			]),
			chapter,
			seats,
			at(2026, 12, 16),
		);
		const labels = rows.filter((row) => row.kind === "day").map((row) => row.label);
		expect(labels).toEqual(["10 de dezembro de 2025", "12 de dezembro"]);
	});

	it("names every author by the current display name, also for an inactive seat, 'Alguém' when gone", () => {
		const renamed = [
			{ ...seats[0]!, displayName: "Bea Mestra" },
			{ ...seats[1]!, status: "inactive" as const },
		];
		const rows = buildFeedRows(
			makePage([...events, event(4, "speech", "gone", at(2026, 12, 16, 1))]),
			chapter,
			renamed,
			at(2026, 12, 16, 10),
		);
		const names = rows.flatMap((row) => (row.kind === "event" ? [row.authorName] : []));
		expect(names).toEqual(["Bea Mestra", "Ana", "Alguém"]);
	});

	it("gives every row a unique key", () => {
		const rows = buildFeedRows(makePage(events), chapter, seats, at(2026, 12, 16, 10));
		expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
	});
});

describe("buildFeedRows (session lines, FEED-06)", () => {
	const day = at(2026, 12, 12, 20);
	const chapter = makeChapter({ number: 2, openedAt: day });

	it("draws the start line of an empty session, with the chapter's time", () => {
		expect(buildFeedRows(makePage(), chapter, seats, day)).toEqual([
			{ kind: "chapterStart", key: "chapter-2", number: 2, openedAt: day },
		]);
	});

	it("never turns chapter.opened into a row, and keeps the end line at its seq", () => {
		const page = makePage([
			event(4, "chapter.opened", "gm", day, 2),
			event(5, "speech", "p1", day + 1, 2),
			event(6, "chapter.closed", "gm", day + 2, 2),
		]);
		expect(view(buildFeedRows(page, chapter, seats, day))).toEqual(["start 2", "Hoje", 5, 6]);
	});

	it("keeps the earlier end line when the session is reopened, both by the GM (criterion 3)", () => {
		const page = makePage([
			event(5, "speech", "p1", day, 2),
			event(6, "chapter.closed", "gm", day + 1, 2),
			event(7, "chapter.reopened", "gm", day + 2, 2),
			event(8, "speech", "p1", day + 3, 2),
		]);
		const rows = buildFeedRows(page, chapter, seats, day);
		expect(view(rows)).toEqual(["start 2", "Hoje", 5, 6, 7, 8]);
		expect(rows[4]).toMatchObject({ event: { type: "chapter.reopened" }, authorName: "Bea" });
	});

	it("leaves the start line out while there are older messages to load", () => {
		const page = makePage([event(5, "speech", "p1", day, 2)], { hasMoreBefore: true });
		expect(view(buildFeedRows(page, chapter, seats, day))).toEqual(["Hoje", 5]);
	});

	it("gives the author of each row to the follow-scroll (null for a divider or start line)", () => {
		const page = makePage([event(5, "action", "p1", day, 2)]);
		expect(buildFeedRows(page, chapter, seats, day).map(rowAuthor)).toEqual([null, null, "p1"]);
	});
});

describe("buildFeedRows for the Conversa (Phase 2 D-08)", () => {
	it("has day rows and events, and no session line", () => {
		const day = at(2026, 12, 12, 20);
		const page = makePage([
			{ ...event(1, "table.created", "gm", day), chapterNumber: null },
			{ ...event(2, "ooc", "p1", day + 1), chapterNumber: null },
		]);
		expect(view(buildFeedRows(page, null, seats, day))).toEqual(["Hoje", 1, 2]);
		expect(buildFeedRows(makePage(), null, seats, day)).toEqual([]);
	});
});

describe("hasConversationMessages", () => {
	it("counts what people wrote, not the table's own lines", () => {
		const lines = [event(1, "table.created", "gm", 1), event(2, "member.joined", "p1", 2)];
		expect(hasConversationMessages(makePage(lines))).toBe(false);
		expect(hasConversationMessages(makePage([...lines, event(3, "ooc", "p1", 3)]))).toBe(true);
		expect(hasConversationMessages(makePage(lines, { hasMoreBefore: true }))).toBe(true);
	});
});

describe("hasStoryMessages", () => {
	it("is false for an empty window and for one with only session lines", () => {
		expect(hasStoryMessages(makePage())).toBe(false);
		expect(hasStoryMessages(makePage([event(1, "chapter.closed", "gm", 1)]))).toBe(false);
	});

	it.each(["narration", "action", "speech"] as const)("is true with a %s", (type) => {
		expect(hasStoryMessages(makePage([event(2, type, "p1", 2)]))).toBe(true);
	});

	it("is true when there are older messages to load", () => {
		expect(hasStoryMessages(makePage([], { hasMoreBefore: true }))).toBe(true);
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
