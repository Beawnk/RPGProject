import { describe, expect, it } from "vitest";
import {
	applyChapters,
	applySnapshot,
	emptyFeedState,
	isLateSnapshot,
	receiveEvents,
	storyMissing,
	type Chapter,
	type ChapterList,
	type FeedPage,
	type FeedState,
	type Snapshot,
	type TableEvent,
} from "../src/index";

/** A story narration of `chapterNumber` (null: a Conversa row). */
function event(seq: number, chapterNumber: number | null = 1, type?: TableEvent["type"]) {
	return {
		seq,
		type: type ?? (chapterNumber === null ? "member.joined" : "narration"),
		seatId: "gm",
		body: `e${seq}`,
		createdAt: 1000 + seq,
		chapterNumber,
		audience: { kind: "table" },
		targetSeq: null,
	} satisfies TableEvent;
}

function page(events: TableEvent[], overrides: Partial<FeedPage> = {}): FeedPage {
	return {
		events,
		hasMoreBefore: false,
		hasMoreAfter: false,
		beforeCursor: events[0]?.seq ?? null,
		afterCursor: events.at(-1)?.seq ?? null,
		...overrides,
	};
}

const EMPTY_WINDOW = page([]);

const open = (number: number, title: string | null = null): Chapter => ({
	number,
	title,
	openedAt: number,
	closedAt: null,
});
const closed = (number: number): Chapter => ({ ...open(number), closedAt: number + 1 });
const list = (revision: number, ...items: Chapter[]): ChapterList => ({ revision, items });

function snapshot(overrides: Partial<Snapshot> = {}): Snapshot {
	return {
		table: { id: "t", name: "Mesa", createdAt: 1 },
		mySeatId: "gm",
		seats: { revision: 0, items: [] },
		chapters: list(1, open(1)),
		headSeq: 100,
		story: { chapterNumber: 1, page: page([event(99), event(100)]) },
		conversation: page([event(1, null)]),
		...overrides,
	};
}

/** A table already open on Sessão 1 (cursor 100). */
const opened = (overrides: Partial<Snapshot> = {}): FeedState =>
	applySnapshot(emptyFeedState, snapshot(overrides));

const seqs = (window: FeedPage | null) => window?.events.map((e) => e.seq);
const pendingSeqs = (state: FeedState) => state.pending.map((e) => e.seq);

/** Freezes everything reachable, so a function that mutates its input throws. */
function deepFreeze<T>(value: T): T {
	if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
		Object.freeze(value);
		for (const child of Object.values(value)) deepFreeze(child);
	}
	return value;
}

describe("receiveEvents (Phase 2 D-13)", () => {
	it("holds everything in pending until the first snapshot", () => {
		const state = receiveEvents(receiveEvents(emptyFeedState, [event(5)]), [event(4, null)]);
		expect(pendingSeqs(state)).toEqual([4, 5]);
		expect(state.story).toBeNull();
		expect(state.conversation).toBeNull();
	});

	it("merges an event with no chapter into the Conversa window", () => {
		const state = receiveEvents(opened(), [event(101, null)]);
		expect(seqs(state.conversation)).toEqual([1, 101]);
		expect(seqs(state.story)).toEqual([99, 100]);
	});

	it("merges an event of the chapter on screen by seq, with no duplicate", () => {
		const state = receiveEvents(opened(), [event(102), event(101), event(100)]);
		expect(seqs(state.story)).toEqual([99, 100, 101, 102]);
		expect(state.pending).toEqual([]);
	});

	it("keeps it waiting while the window does not reach the end of the chapter", () => {
		const start = opened({
			story: { chapterNumber: 1, page: page([event(2), event(3)], { hasMoreAfter: true }) },
		});
		const state = receiveEvents(start, [event(101)]);
		expect(seqs(state.story)).toEqual([2, 3]);
		expect(pendingSeqs(state)).toEqual([101]);
	});

	it("keeps an event of an unknown chapter until applyChapters brings the chapter", () => {
		const waiting = receiveEvents(opened(), [event(102, 2)]);
		expect(pendingSeqs(waiting)).toEqual([102]);
		expect(seqs(waiting.story)).toEqual([99, 100]);

		const state = applyChapters(waiting, list(2, closed(1), open(2)));
		expect(state.viewedChapter).toBe(2);
		expect(seqs(state.story)).toEqual([102]);
		expect(state.pending).toEqual([]);
	});

	it("drops an event of another known chapter (it loads when that chapter is opened)", () => {
		const start = opened({
			chapters: list(2, closed(1), open(2)),
			story: { chapterNumber: 2, page: page([event(100, 2)]) },
		});
		const state = receiveEvents(start, [event(101, 1, "chapter.closed")]);
		expect(seqs(state.story)).toEqual([100]);
		expect(state.pending).toEqual([]);
	});
});

describe("applyChapters (Phase 2 D-13, D-35)", () => {
	it("returns the same state for a list that is not newer", () => {
		const state = opened();
		expect(applyChapters(state, list(1, closed(1)))).toBe(state);
		expect(applyChapters(state, list(0))).toBe(state);
	});

	it("before the first snapshot only stores the list and its revision", () => {
		const state = applyChapters(emptyFeedState, list(2, closed(1), open(2)));
		expect(state).toEqual({
			...emptyFeedState,
			chapters: [closed(1), open(2)],
			chaptersRevision: 2,
		});
		expect(storyMissing(state)).toBe(false);
	});

	it("keeps the window when the chapter on screen stays", () => {
		const start = opened();
		const state = applyChapters(start, list(2, open(1, "O porão")));
		expect(state.chapters[0]!.title).toBe("O porão");
		expect(state.viewedChapter).toBe(1);
		expect(state.story).toBe(start.story);
	});

	it("opens a chapter new to the client as an empty complete window", () => {
		const state = applyChapters(opened(), list(2, closed(1), open(2)));
		expect(state.viewedChapter).toBe(2);
		expect(state.story).toEqual(EMPTY_WINDOW);
		expect(storyMissing(state)).toBe(false);
	});

	it("starts the first chapter of a table that had none", () => {
		const start = opened({ chapters: list(0), story: null });
		expect(start.viewedChapter).toBeNull();
		expect(storyMissing(start)).toBe(false);
		const state = applyChapters(start, list(1, open(1)));
		expect(state.viewedChapter).toBe(1);
		expect(state.story).toEqual(EMPTY_WINDOW);
	});

	it("leaves the window null for a chapter the client already knew, so it gets loaded", () => {
		const start = opened({
			chapters: list(2, closed(1), open(2)),
			story: { chapterNumber: 2, page: page([event(100, 2)]) },
		});
		const state = applyChapters(start, list(3, open(1), closed(2)));
		expect(state.viewedChapter).toBe(1);
		expect(state.story).toBeNull();
		expect(storyMissing(state)).toBe(true);

		// Its live events wait for the load instead of making a window that looks complete.
		expect(pendingSeqs(receiveEvents(state, [event(101, 1)]))).toEqual([101]);
	});
});

describe("applySnapshot (Phase 2 D-13, D-33)", () => {
	it("fills both windows, the list, the chapter on screen and the cursor", () => {
		const state = opened();
		expect(state).toEqual({
			chapters: [open(1)],
			chaptersRevision: 1,
			viewedChapter: 1,
			story: page([event(99), event(100)]),
			conversation: page([event(1, null)]),
			pending: [],
			syncedThrough: 100,
		});
	});

	it("routes what arrived before it, and only what is above its headSeq", () => {
		const early = receiveEvents(emptyFeedState, [event(98), event(101), event(102, null)]);
		const state = applySnapshot(early, snapshot());
		expect(seqs(state.story)).toEqual([99, 100, 101]);
		expect(seqs(state.conversation)).toEqual([1, 102]);
		expect(state.pending).toEqual([]);
	});

	it("ignores the feed of a late snapshot (headSeq below the cursor)", () => {
		const state = opened();
		const late = snapshot({ headSeq: 99, story: { chapterNumber: 1, page: page([event(99)]) } });
		expect(applySnapshot(state, late)).toBe(state);
	});

	it("on a later snapshot keeps the live events above its headSeq", () => {
		const live = receiveEvents(opened(), [event(101), event(103), event(102, null)]);
		const state = applySnapshot(
			live,
			snapshot({
				headSeq: 101,
				story: { chapterNumber: 1, page: page([event(100), event(101)]) },
			}),
		);
		expect(seqs(state.story)).toEqual([100, 101, 103]);
		expect(seqs(state.conversation)).toEqual([1, 102]);
		expect(state.syncedThrough).toBe(101);
	});

	it("does not merge the old windows when the cursor was reset (a reload)", () => {
		const live = receiveEvents(opened(), [event(101)]);
		const reset: FeedState = { ...live, syncedThrough: null };
		const state = applySnapshot(reset, snapshot());
		expect(seqs(state.story)).toEqual([99, 100]);
	});
});

describe("late answers never undo newer state (Phase 2 D-35)", () => {
	it("first snapshot older than a chapters push: the new session stays, complete, with its events", () => {
		const pushed = applyChapters(emptyFeedState, list(2, closed(1), open(2)));
		const live = receiveEvents(pushed, [
			event(106, 1, "chapter.closed"),
			event(107, 2, "chapter.opened"),
			event(108, 2),
		]);
		const state = applySnapshot(live, snapshot({ headSeq: 105, chapters: list(1, open(1)) }));

		expect(state.viewedChapter).toBe(2);
		expect(state.chapters).toEqual([closed(1), open(2)]);
		expect(state.chaptersRevision).toBe(2);
		expect(storyMissing(state)).toBe(false);
		expect(state.story).toMatchObject({ hasMoreBefore: false, hasMoreAfter: false });
		expect(seqs(state.story)).toContain(108);
		expect(seqs(state.story)).not.toContain(100);
		expect(state.pending.filter((e) => e.chapterNumber === 2)).toEqual([]);
	});

	it("keeps a newer title when a snapshot with the same headSeq and a lower revision arrives", () => {
		const renamed = applyChapters(opened(), list(4, open(1, "O porão")));
		const state = applySnapshot(renamed, snapshot({ chapters: list(3, open(1, "Antigo")) }));
		expect(state.chapters[0]!.title).toBe("O porão");
		expect(state.chaptersRevision).toBe(4);
		expect(seqs(state.story)).toEqual([99, 100]);
	});

	it("asks for the window again when the snapshot is older than a push that reopened a known session", () => {
		const start = opened({
			chapters: list(2, closed(1), open(2)),
			story: { chapterNumber: 2, page: page([event(100, 2)]) },
		});
		const reopened = applyChapters(start, list(3, open(1), closed(2)));
		const state = applySnapshot(
			reopened,
			snapshot({
				headSeq: 100,
				chapters: list(2, closed(1), open(2)),
				story: { chapterNumber: 2, page: page([event(100, 2)]) },
			}),
		);
		expect(state.viewedChapter).toBe(1);
		expect(storyMissing(state)).toBe(true);
	});

	it("knows a late snapshot by its headSeq", () => {
		expect(isLateSnapshot(emptyFeedState, snapshot())).toBe(false);
		expect(isLateSnapshot(opened(), snapshot({ headSeq: 99 }))).toBe(true);
		expect(isLateSnapshot(opened(), snapshot({ headSeq: 100 }))).toBe(false);
	});
});

describe("the pure functions never change their input", () => {
	it("works on frozen state, events, lists and snapshots", () => {
		const start = deepFreeze(receiveEvents(opened(), [event(102, 2)]));
		const events = deepFreeze([event(103), event(104, null)]);
		const chapters = deepFreeze(list(2, closed(1), open(2)));
		const next = deepFreeze(snapshot({ headSeq: 103 }));
		expect(() => {
			receiveEvents(start, events);
			applyChapters(start, chapters);
			applySnapshot(start, next);
		}).not.toThrow();
	});
});
