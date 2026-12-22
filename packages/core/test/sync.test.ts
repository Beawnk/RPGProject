import { describe, expect, it } from "vitest";
import {
	advanceCursor,
	applyCatchUp,
	applyChapters,
	applySnapshot,
	beginReload,
	CATCH_UP_MAX_EVENTS,
	catchUpStep,
	emptyFeedState,
	isLateSnapshot,
	receiveEvents,
	seqQuerySchema,
	storyMissing,
	type CatchUpPage,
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

/** A catch-up answer: `scannedThrough` is headSeq (the last page) unless told otherwise. */
function catchUpPage(events: TableEvent[], overrides: Partial<CatchUpPage> = {}): CatchUpPage {
	const headSeq = overrides.headSeq ?? events.at(-1)?.seq ?? 100;
	return {
		events,
		scannedThrough: headSeq,
		headSeq,
		mySeatId: "gm",
		seats: { revision: 0, items: [] },
		chapters: list(1, open(1)),
		...overrides,
	};
}

describe("seqQuerySchema (T-02-05-05)", () => {
	it("takes digits up to a safe integer, 0 included", () => {
		expect(seqQuerySchema.parse("0")).toBe(0);
		expect(seqQuerySchema.parse("1204")).toBe(1204);
		expect(seqQuerySchema.parse(String(Number.MAX_SAFE_INTEGER))).toBe(Number.MAX_SAFE_INTEGER);
	});

	it.each([
		undefined,
		null,
		5,
		"",
		" 5",
		"abc",
		"-1",
		"+1",
		"1.5",
		"1e3",
		"0x10",
		"9007199254740992",
	])("refuses %j", (value) => {
		expect(seqQuerySchema.safeParse(value).success).toBe(false);
	});
});

describe("catchUpStep (Phase 2 D-27, D-33)", () => {
	const step = (after: number, scannedThrough: number, headSeq: number, isFirst = true) =>
		catchUpStep(after, { scannedThrough, headSeq }, isFirst);

	it("is done when the server looked at everything, whatever was visible", () => {
		expect(step(100, 100, 100)).toBe("done");
		expect(step(100, 140, 140)).toBe("done");
	});

	it("asks for more while rows are left", () => {
		expect(step(100, 300, 350)).toBe("more");
		expect(step(300, 350, 350, false)).toBe("done");
	});

	it("catches up exactly 1,000 missing events and reloads for 1,001", () => {
		expect(CATCH_UP_MAX_EVENTS).toBe(1000);
		expect(step(100, 300, 1100)).toBe("more");
		expect(step(100, 300, 1101)).toBe("reload");
	});

	it("decides the long absence on the first page only", () => {
		expect(step(300, 500, 1600, false)).toBe("more");
	});

	it("reloads for a cursor above headSeq, on any page", () => {
		expect(step(101, 100, 100)).toBe("reload");
		expect(step(101, 100, 100, false)).toBe("reload");
	});

	it("reloads instead of asking the same page forever when the server looked at nothing", () => {
		expect(step(100, 100, 150, false)).toBe("reload");
	});
});

describe("advanceCursor (Phase 2 D-27)", () => {
	it("moves forward and never back", () => {
		const state = opened();
		expect(advanceCursor(state, 105).syncedThrough).toBe(105);
		expect(advanceCursor(state, 100)).toBe(state);
		expect(advanceCursor(state, 99)).toBe(state);
	});

	it("does not invent a cursor before a snapshot", () => {
		expect(advanceCursor(emptyFeedState, 5)).toBe(emptyFeedState);
	});
});

describe("applyCatchUp (Phase 2 D-27)", () => {
	it("places the missed events in both windows, in order, and moves the cursor", () => {
		const state = applyCatchUp(opened(), catchUpPage([event(101), event(102, null), event(104)]));
		expect(seqs(state.story)).toEqual([99, 100, 101, 104]);
		expect(seqs(state.conversation)).toEqual([1, 102]);
		expect(state.syncedThrough).toBe(104);
	});

	it("moves the cursor to scannedThrough when every event of the page is hidden", () => {
		const start = opened();
		const state = applyCatchUp(start, catchUpPage([], { scannedThrough: 300, headSeq: 350 }));
		expect(state.syncedThrough).toBe(300);
		expect(state.story).toBe(start.story);
	});

	it("does not repeat events that arrived live before the page", () => {
		const live = receiveEvents(opened(), [event(103), event(104, null)]);
		const state = applyCatchUp(live, catchUpPage([event(101), event(103), event(104, null)]));
		expect(seqs(state.story)).toEqual([99, 100, 101, 103]);
		expect(seqs(state.conversation)).toEqual([1, 104]);
	});

	it("shows the session that opened during the drop, complete", () => {
		const state = applyCatchUp(
			opened(),
			catchUpPage(
				[
					event(101),
					event(102, 1, "chapter.closed"),
					event(103, 2, "chapter.opened"),
					event(104, 2),
				],
				{ chapters: list(2, closed(1), open(2)) },
			),
		);
		expect(state.viewedChapter).toBe(2);
		expect(seqs(state.story)).toEqual([103, 104]);
		expect(state.story).toMatchObject({ hasMoreBefore: false, hasMoreAfter: false });
		expect(state.pending).toEqual([]);
	});

	it("shows a session that opened two pages ahead: the first page already has the list", () => {
		const chapters = list(2, closed(1), open(2));
		const first = applyCatchUp(
			opened(),
			catchUpPage([event(101)], { chapters, scannedThrough: 300, headSeq: 520 }),
		);
		expect(first.viewedChapter).toBe(2);
		expect(first.syncedThrough).toBe(300);

		const second = applyCatchUp(
			first,
			catchUpPage([event(301)], { chapters, scannedThrough: 500, headSeq: 520 }),
		);
		const third = applyCatchUp(second, catchUpPage([event(510, 2), event(520, 2)], { chapters }));
		expect(seqs(third.story)).toEqual([510, 520]);
		expect(third.syncedThrough).toBe(520);
	});

	it("a slow page never undoes a newer chapters push", () => {
		const pushed = applyChapters(opened(), list(2, closed(1), open(2)));
		const live = receiveEvents(pushed, [event(106, 2, "chapter.opened"), event(107, 2)]);
		const state = applyCatchUp(live, catchUpPage([event(101), event(105)]));
		expect(state.chaptersRevision).toBe(2);
		expect(state.chapters).toEqual([closed(1), open(2)]);
		expect(state.viewedChapter).toBe(2);
		expect(seqs(state.story)).toEqual([106, 107]);
		expect(state.pending).toEqual([]);
		expect(state.syncedThrough).toBe(105);
	});

	it("ignores what a snapshot applied meanwhile already covers, so no gap hides in a window", () => {
		const start = opened();
		const loaded = applySnapshot(
			start,
			snapshot({
				headSeq: 400,
				story: { chapterNumber: 1, page: page([event(390), event(400)], { hasMoreBefore: true }) },
			}),
		);
		const state = applyCatchUp(
			loaded,
			catchUpPage([event(101), event(300)], { scannedThrough: 300, headSeq: 400 }),
		);
		expect(seqs(state.story)).toEqual([390, 400]);
		expect(state.syncedThrough).toBe(400);
	});

	it("changes nothing while a reload waits for its snapshot", () => {
		const reset = beginReload(opened());
		expect(applyCatchUp(reset, catchUpPage([event(101)]))).toBe(reset);
	});
});

describe("beginReload (Phase 2 D-33)", () => {
	it("forgets the cursor, the chapter revision and what waited, and keeps the screen", () => {
		const start = receiveEvents(opened(), [event(102, 2)]);
		expect(beginReload(start)).toEqual({
			...start,
			chaptersRevision: null,
			pending: [],
			syncedThrough: null,
		});
	});

	it("lets in a snapshot with a lower headSeq and drops the old windows", () => {
		const lower = snapshot({
			headSeq: 40,
			chapters: list(0, open(1, "De novo")),
			story: { chapterNumber: 1, page: page([event(40)]) },
			conversation: page([event(2, null)]),
		});
		const start = opened();
		expect(applySnapshot(start, lower)).toBe(start);

		const state = applySnapshot(beginReload(start), lower);
		expect(seqs(state.story)).toEqual([40]);
		expect(seqs(state.conversation)).toEqual([2]);
		expect(state.chapters).toEqual([open(1, "De novo")]);
		expect(state.syncedThrough).toBe(40);
	});

	it("a chapters push between the reset and the snapshot wins when it is newer", () => {
		const pushed = applyChapters(beginReload(opened()), list(3, closed(1), open(2)));
		const live = receiveEvents(pushed, [event(1501, 2, "chapter.opened"), event(1502, 2)]);
		const state = applySnapshot(live, snapshot({ headSeq: 1500, chapters: list(2, open(1)) }));
		expect(state.viewedChapter).toBe(2);
		expect(state.chaptersRevision).toBe(3);
		expect(seqs(state.story)).toEqual([1501, 1502]);
		expect(state.pending).toEqual([]);
	});

	it("an older push loses to the snapshot", () => {
		const pushed = applyChapters(beginReload(opened()), list(2, open(1)));
		const state = applySnapshot(
			pushed,
			snapshot({
				headSeq: 1500,
				chapters: list(3, closed(1), open(2)),
				story: { chapterNumber: 2, page: page([event(1500, 2)]) },
			}),
		);
		expect(state.viewedChapter).toBe(2);
		expect(seqs(state.story)).toEqual([1500]);
	});

	it("a long absence and another seat end in the same state: the snapshot's", () => {
		const next = snapshot({
			headSeq: 1500,
			mySeatId: "p1",
			story: { chapterNumber: 1, page: page([event(1500)], { hasMoreBefore: true }) },
		});
		const live = receiveEvents(opened(), [event(101), event(102, 2)]);
		const fromLongAbsence = applySnapshot(beginReload(live), next);
		const fromOtherSeat = applySnapshot(beginReload(opened()), next);
		expect(fromLongAbsence).toEqual(applySnapshot(emptyFeedState, next));
		expect(fromOtherSeat).toEqual(fromLongAbsence);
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
			applyCatchUp(start, deepFreeze(catchUpPage([event(103), event(104, null)])));
			advanceCursor(start, 200);
			beginReload(start);
		}).not.toThrow();
	});
});
