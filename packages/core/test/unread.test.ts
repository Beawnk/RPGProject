import { describe, expect, it } from "vitest";
import {
	countUnread,
	nothingRead,
	readCursorSchema,
	readThrough,
	seqToRead,
	takeServerCount,
	UNREAD_CAP,
	unreadLabel,
	unreadTotal,
	type ConversationReading,
	type FeedPage,
	type TableEvent,
} from "../src/index";

/** A message of the Conversa by somebody else; the reader is "ana". */
function talk(seq: number, overrides: Partial<TableEvent> = {}): TableEvent {
	return {
		seq,
		type: "message",
		seatId: "gm",
		blocks: [{ type: "ooc", text: `e${seq}` }],
		createdAt: seq,
		chapterNumber: null,
		audience: { kind: "table" },
		targetSeq: null,
		reply: null,
		...overrides,
	};
}
const talks = (from: number, to: number) =>
	Array.from({ length: to - from + 1 }, (_, i) => talk(from + i));

function page(events: TableEvent[]): FeedPage {
	return {
		events,
		hasMoreBefore: false,
		hasMoreAfter: false,
		beforeCursor: events[0]?.seq ?? null,
		afterCursor: events.at(-1)?.seq ?? null,
	};
}

describe("countUnread (FEED-03, Phase 2 D-29)", () => {
	it("counts the messages of others above the cursor", () => {
		expect(countUnread([], 0, "ana")).toBe(0);
		expect(countUnread(talks(1, 5), 0, "ana")).toBe(5);
		expect(countUnread(talks(1, 5), 3, "ana")).toBe(2);
		expect(countUnread(talks(1, 5), 5, "ana")).toBe(0);
	});

	it("never counts my own messages, system lines, edits or the story", () => {
		const events = [
			talk(1, { seatId: "ana" }),
			talk(2, { type: "member.joined" }),
			talk(3, { type: "message.edited", targetSeq: 1 }),
			talk(4, { chapterNumber: 1 }),
		];
		expect(countUnread(events, 0, "ana")).toBe(0);
		expect(countUnread([...events, talk(5)], 0, "ana")).toBe(1);
	});
});

describe("unreadTotal: the server's count and what came after it", () => {
	const total = (events: TableEvent[], base = { count: 3, throughSeq: 20 }, cursor = 10) =>
		unreadTotal({ base, events, cursor, viewerId: "ana" });

	it("a live event the server already counted is not counted twice", () => {
		expect(total([])).toBe(3);
		expect(total(talks(18, 20))).toBe(3);
	});

	it("a live event after the count adds to it", () => {
		expect(total(talks(18, 21))).toBe(4);
		expect(total([talk(21, { seatId: "ana" })])).toBe(3);
	});

	it("stops at the cap, from the server or from live events", () => {
		expect(total(talks(21, 26))).toBe(9);
		expect(total(talks(21, 27))).toBe(10);
		expect(total(talks(21, 60))).toBe(UNREAD_CAP);
		expect(total([talk(21)], { count: UNREAD_CAP, throughSeq: 20 })).toBe(UNREAD_CAP);
	});
});

describe("unreadLabel (UI-SPEC Não lidas)", () => {
	it.each([
		[0, null],
		[1, "1"],
		[9, "9"],
		[10, "9+"],
		[12, "9+"],
	])("%i shows %s", (count, label) => {
		expect(unreadLabel(count)).toBe(label);
	});
});

describe("what a client holds about its own reading", () => {
	const held = (cursor: number, count: number, throughSeq: number): ConversationReading => ({
		conversationCursor: cursor,
		unreadBase: { count, throughSeq },
	});
	const server = (conversationCursor: number, conversationUnread: number, headSeq: number) => ({
		conversationCursor,
		conversationUnread,
		headSeq,
	});

	it("takes the server's count and cursor, also from another window of the same seat", () => {
		expect(takeServerCount(nothingRead, server(4, 2, 9))).toEqual(held(4, 2, 9));
		expect(takeServerCount(held(4, 2, 9), server(9, 1, 12))).toEqual(held(9, 1, 12));
		expect(takeServerCount(held(4, 2, 9), server(4, 5, 12))).toEqual(held(4, 5, 12));
	});

	it("a count made before my last reading does not bring the pill back", () => {
		expect(takeServerCount(held(9, 0, 9), server(4, 2, 12))).toEqual(held(9, 0, 9));
	});

	it("reading empties the count and only moves forward", () => {
		expect(readThrough(held(4, 2, 9), 9)).toEqual(held(9, 0, 9));
		expect(readThrough(held(9, 1, 12), 9)).toEqual(held(9, 1, 12));
		expect(readThrough(held(9, 1, 12), 3)).toEqual(held(9, 1, 12));
		expect(readThrough(nothingRead, 9)).toEqual(nothingRead);
	});

	describe("seqToRead", () => {
		const toRead = (events: TableEvent[], reading = held(0, 0, 0), syncedThrough = 100) =>
			seqToRead({ conversation: page(events), syncedThrough }, reading, "ana");

		it("is the last seq of the window while something in it is unread", () => {
			expect(toRead(talks(1, 5))).toBe(5);
			expect(toRead([...talks(1, 5), talk(6, { seatId: "ana" })])).toBe(6);
			// The unread ones are older than the window: whoever is at the end has passed them.
			expect(toRead([talk(50, { seatId: "ana" })], held(3, 10, 50))).toBe(50);
		});

		it("is null with nothing unread, so no request is made for my own messages", () => {
			expect(toRead([])).toBeNull();
			expect(toRead([talk(1, { seatId: "ana" })])).toBeNull();
			expect(toRead(talks(1, 5), held(5, 0, 5))).toBeNull();
		});

		it("is null before the first snapshot", () => {
			expect(seqToRead({ conversation: null, syncedThrough: null }, nothingRead, "ana")).toBeNull();
			expect(toRead(talks(1, 5), nothingRead)).toBeNull();
		});

		it("never passes the sync cursor: what a drop left out was not seen", () => {
			// 8 came live before the catch-up brought 6 and 7.
			expect(toRead([...talks(1, 5), talk(8)], held(0, 5, 5), 5)).toBe(5);
			expect(toRead([...talks(1, 5), talk(8)], held(5, 0, 5), 5)).toBeNull();
			expect(toRead(talks(1, 8), held(5, 0, 5), 8)).toBe(8);
		});
	});
});

describe("readCursorSchema (T-02-12-04)", () => {
	const body = { channel: "conversation", seq: 5 };

	it("takes the Conversa and a seq", () => {
		expect(readCursorSchema.parse(body)).toEqual(body);
		expect(readCursorSchema.safeParse({ ...body, seq: 0 }).success).toBe(true);
	});

	it.each([
		{ ...body, seq: -1 },
		{ ...body, seq: 1.5 },
		{ ...body, seq: "5" },
		{ ...body, seq: Number.MAX_SAFE_INTEGER + 1 },
		{ ...body, channel: "story" },
		{ ...body, seatId: "gm" },
		{ seq: 5 },
		{ channel: "conversation" },
	])("refuses %j", (input) => {
		expect(readCursorSchema.safeParse(input).success).toBe(false);
	});
});
