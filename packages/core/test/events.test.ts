import { describe, expect, it } from "vitest";
import {
	NOT_IN_PAGES,
	feedPageSchema,
	mergeEvents,
	snapshotSchema,
	tableEventSchema,
	type TableEvent,
} from "../src/index";

const event = (seq: number, text = `e${seq}`): TableEvent => ({
	seq,
	type: "message",
	seatId: "seat-1",
	blocks: [{ type: "narration", text }],
	createdAt: 1000 + seq,
	chapterNumber: 1,
	audience: { kind: "table" },
	targetSeq: null,
	reply: null,
});

describe("mergeEvents", () => {
	it("sorts by seq whatever the input order", () => {
		const merged = mergeEvents([event(3), event(1)], [event(2)]);
		expect(merged.map((e) => e.seq)).toEqual([1, 2, 3]);
	});

	it("dedupes by seq", () => {
		const merged = mergeEvents([event(1), event(2)], [event(2), event(1), event(3)]);
		expect(merged.map((e) => e.seq)).toEqual([1, 2, 3]);
	});

	it("keeps the incoming copy for an equal seq", () => {
		const merged = mergeEvents([event(1, "old")], [event(1, "new")]);
		expect(merged).toEqual([event(1, "new")]);
	});

	it("does not mutate its inputs", () => {
		const current = [event(2), event(1)];
		mergeEvents(current, [event(3)]);
		expect(current.map((e) => e.seq)).toEqual([2, 1]);
	});
});

describe("tableEventSchema (Phase 2 chapters)", () => {
	it("accepts the chapter lifecycle types and a null chapterNumber for system events", () => {
		for (const type of ["chapter.opened", "chapter.closed", "chapter.reopened"]) {
			expect(tableEventSchema.safeParse({ ...event(1), type }).success).toBe(true);
		}
		expect(
			tableEventSchema.safeParse({ ...event(1), type: "member.joined", chapterNumber: null })
				.success,
		).toBe(true);
	});

	it("refuses an event without chapterNumber or with a fractional one", () => {
		const withoutChapter: Partial<TableEvent> = { ...event(1) };
		delete withoutChapter.chapterNumber;
		expect(tableEventSchema.safeParse(withoutChapter).success).toBe(false);
		expect(tableEventSchema.safeParse({ ...event(1), chapterNumber: 1.5 }).success).toBe(false);
	});
});

describe("tableEventSchema (wire format)", () => {
	it("carries the audience and the target of an event", () => {
		const whisper = { ...event(1), audience: { kind: "whisper", to: ["s2"] }, targetSeq: 7 };
		expect(tableEventSchema.safeParse(whisper).success).toBe(true);
	});

	it("refuses an event without audience or targetSeq", () => {
		for (const field of ["audience", "targetSeq"] as const) {
			const incomplete: Partial<TableEvent> = { ...event(1) };
			delete incomplete[field];
			expect(tableEventSchema.safeParse(incomplete).success, field).toBe(false);
		}
	});
});

const page = (events: TableEvent[]) => ({
	events,
	hasMoreBefore: false,
	hasMoreAfter: false,
	beforeCursor: events[0]?.seq ?? null,
	afterCursor: events.at(-1)?.seq ?? null,
});

describe("feedPageSchema (Phase 2 D-13)", () => {
	it("accepts an empty window with null cursors", () => {
		expect(feedPageSchema.safeParse(page([])).success).toBe(true);
	});

	it("knows which types are not rows of a page", () => {
		expect(NOT_IN_PAGES).toEqual(["chapter.opened", "message.edited"]);
	});
});

describe("snapshotSchema (wire format)", () => {
	const snapshot = {
		table: { id: "t", name: "Mesa", createdAt: 1 },
		mySeatId: "s1",
		seats: { revision: 3, items: [] },
		chapters: { revision: 1, items: [{ number: 1, title: null, openedAt: 1, closedAt: null }] },
		headSeq: 1,
		story: { chapterNumber: 1, page: page([event(1)]) },
		conversation: page([]),
		conversationCursor: 0,
		conversationUnread: 0,
	};

	it("carries both windows, the revisioned lists and headSeq", () => {
		expect(snapshotSchema.safeParse(snapshot).success).toBe(true);
	});

	it("accepts a table with no chapter (story null)", () => {
		expect(snapshotSchema.safeParse({ ...snapshot, story: null }).success).toBe(true);
	});

	it("refuses a snapshot without a chapter list or with a bare seat array", () => {
		const withoutChapters: Partial<typeof snapshot> = { ...snapshot };
		delete withoutChapters.chapters;
		expect(snapshotSchema.safeParse(withoutChapters).success).toBe(false);
		expect(snapshotSchema.safeParse({ ...snapshot, seats: [] }).success).toBe(false);
	});

	it("refuses one that does not say what the reader has read (Phase 2 D-29)", () => {
		for (const field of ["conversationCursor", "conversationUnread"]) {
			const read = snapshotSchema.safeParse({ ...snapshot, [field]: undefined });
			expect(read.success, field).toBe(false);
		}
	});
});
