import { describe, expect, it } from "vitest";
import { mergeEvents, snapshotSchema, tableEventSchema, type TableEvent } from "../src/index";

const event = (seq: number, body = `e${seq}`): TableEvent => ({
	seq,
	type: "narration",
	seatId: "seat-1",
	body,
	createdAt: 1000 + seq,
	chapterNumber: 1,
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

describe("snapshotSchema (Phase 2 chapters)", () => {
	it("carries the chapter list with its revision", () => {
		const snapshot = {
			table: { id: "t", name: "Mesa", createdAt: 1 },
			mySeatId: "s1",
			seats: [],
			events: [event(1)],
			chapters: { revision: 1, items: [{ number: 1, title: null, openedAt: 1, closedAt: null }] },
		};
		expect(snapshotSchema.safeParse(snapshot).success).toBe(true);
		const withoutChapters: Partial<typeof snapshot> = { ...snapshot };
		delete withoutChapters.chapters;
		expect(snapshotSchema.safeParse(withoutChapters).success).toBe(false);
	});
});
