import { describe, expect, it } from "vitest";
import {
	advanceCursor,
	applyCatchUp,
	applyChapters,
	applyNewerPage,
	applyOlderPage,
	applySnapshot,
	beginReload,
	CATCH_UP_MAX_EVENTS,
	catchUpPageSchema,
	catchUpStep,
	chapterLoaded,
	emptyFeedState,
	pageCursor,
	pageQuerySchema,
	receiveEvents,
	requestChapter,
	seqQuerySchema,
	storyEndLoaded,
	storyMissing,
	UNREAD_CAP,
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
		type: type ?? (chapterNumber === null ? "member.joined" : "message"),
		seatId: "gm",
		blocks: [{ type: "narration", text: `e${seq}` }],
		createdAt: 1000 + seq,
		chapterNumber,
		audience: { kind: "table" },
		targetSeq: null,
		reply: null,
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
		conversationCursor: 0,
		conversationUnread: 0,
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
			openedFrom: "end",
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

	it.each([99, 100, 105])(
		"changes nothing in the feed once there is a cursor (headSeq %i): the catch-up brings the rest",
		(headSeq) => {
			const live = receiveEvents(opened(), [event(101), event(103), event(102, null)]);
			const again = snapshot({ headSeq, story: { chapterNumber: 1, page: page([event(99)]) } });
			expect(applySnapshot(live, again)).toBe(live);
		},
	);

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

	it("asks for the window when the first snapshot is older than a push that reopened a session", () => {
		const pushed = applyChapters(emptyFeedState, list(3, open(1), closed(2)));
		const state = applySnapshot(
			pushed,
			snapshot({
				chapters: list(2, closed(1), open(2)),
				story: { chapterNumber: 2, page: page([event(100, 2)]) },
			}),
		);
		expect(state.viewedChapter).toBe(1);
		expect(storyMissing(state)).toBe(true);
	});

	it("takes only a newer chapter list from a second snapshot", () => {
		const again = snapshot({ headSeq: 105, chapters: list(2, open(1, "O porão")) });
		const state = applySnapshot(opened(), again);
		expect(state.chapters[0]!.title).toBe("O porão");
		expect(state.syncedThrough).toBe(100);
		expect(seqs(state.story)).toEqual([99, 100]);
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
		conversationCursor: 0,
		conversationUnread: 0,
		...overrides,
	};
}

describe("the reading fields of a catch-up page (Phase 2 D-29)", () => {
	it("are required, and the count stops at UNREAD_CAP", () => {
		const read = (fields: object) =>
			catchUpPageSchema.safeParse({ ...catchUpPage([]), ...fields }).success;
		expect(read({ conversationCursor: 7, conversationUnread: UNREAD_CAP })).toBe(true);
		expect(read({ conversationUnread: UNREAD_CAP + 1 })).toBe(false);
		expect(read({ conversationCursor: undefined })).toBe(false);
		expect(read({ conversationUnread: undefined })).toBe(false);
	});
});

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

	it("ignores what a reload meanwhile already covers, so no gap hides in a window", () => {
		const loaded = applySnapshot(
			beginReload(opened()),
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

describe("reading any chapter (FEED-06, Phase 2 D-13)", () => {
	const three = list(3, closed(1), closed(2), open(3));
	/** On Sessão 3, the open one (cursor 100). */
	const onThree = (): FeedState =>
		opened({
			chapters: three,
			story: { chapterNumber: 3, page: page([event(99, 3), event(100, 3)]) },
		});

	it("puts the chosen chapter on screen with no window: a closed one opens at its beginning", () => {
		const state = requestChapter(onThree(), 1);
		expect(state).toMatchObject({ viewedChapter: 1, story: null, openedFrom: "start" });
		expect(storyMissing(state)).toBe(true);
		expect(state.conversation).toEqual(onThree().conversation);
	});

	it("the open one opens at its end", () => {
		const state = requestChapter(requestChapter(onThree(), 1), 3);
		expect(state).toMatchObject({ viewedChapter: 3, story: null, openedFrom: "end" });
	});

	it("a chapter the table does not have changes nothing", () => {
		const state = onThree();
		expect(requestChapter(state, 4)).toBe(state);
	});

	it("the page fills the window", () => {
		const first = page([event(2), event(3)], { hasMoreAfter: true });
		const state = chapterLoaded(requestChapter(onThree(), 1), 1, first);
		expect(state.story).toEqual(first);
		expect(storyMissing(state)).toBe(false);
	});

	it("a late page of another chapter is ignored", () => {
		const back = requestChapter(requestChapter(onThree(), 1), 3);
		expect(chapterLoaded(back, 1, page([event(2)]))).toBe(back);
	});

	it("a page that arrives after a snapshot filled the window is ignored", () => {
		const state = onThree();
		expect(chapterLoaded(state, 3, page([event(99, 3)]))).toBe(state);
	});

	it("a live event that arrives while the chapter loads shows after it, once", () => {
		const asked = requestChapter(requestChapter(onThree(), 1), 3);
		const live = receiveEvents(asked, [event(101, 3), event(102, 3), event(103, 2)]);
		expect(live.story).toBeNull();
		expect(pendingSeqs(live)).toEqual([101, 102]);

		const state = chapterLoaded(live, 3, page([event(100, 3), event(101, 3)]));
		expect(seqs(state.story)).toEqual([100, 101, 102]);
		expect(state.pending).toEqual([]);
	});

	it("a live event goes on waiting while the page does not reach the end", () => {
		const live = receiveEvents(requestChapter(onThree(), 3), [event(180, 3)]);
		const state = chapterLoaded(live, 3, page([event(5, 3)], { hasMoreAfter: true }));
		expect(seqs(state.story)).toEqual([5]);
		expect(pendingSeqs(state)).toEqual([180]);
	});

	it("an event from before a window with more before it never hides the gap", () => {
		const window = page([event(150, 3), event(151, 3)], { hasMoreBefore: true });
		const loaded = chapterLoaded(requestChapter(onThree(), 3), 3, window);
		// The cursor is still 100: the catch-up brings 101 again, long before the window.
		const state = applyCatchUp(
			loaded,
			catchUpPage([event(101, 3), event(151, 3), event(152, 3)], { chapters: three }),
		);
		expect(seqs(state.story)).toEqual([150, 151, 152]);
	});

	it("leaving a chapter drops what waited for it and keeps what waits for an unknown one", () => {
		const waiting = receiveEvents(requestChapter(onThree(), 3), [event(101, 3), event(102, 4)]);
		expect(pendingSeqs(requestChapter(waiting, 1))).toEqual([102]);
	});

	it("a new session does not take away who reads an older one, loaded or still loading", () => {
		const four = list(4, closed(1), closed(2), closed(3), open(4));
		const asked = requestChapter(onThree(), 1);
		expect(applyChapters(asked, four)).toMatchObject({ viewedChapter: 1, story: null });
		const reading = chapterLoaded(asked, 1, page([event(2)]));
		expect(applyChapters(reading, four)).toMatchObject({ viewedChapter: 1, openedFrom: "start" });
	});

	it("who was on the current one moves to the new one, at its end", () => {
		const onlyClosed = opened({ chapters: list(3, closed(1), closed(2)), story: null });
		const reading = chapterLoaded(requestChapter(onlyClosed, 2), 2, page([event(50, 2)]));
		expect(reading.openedFrom).toBe("start");
		const state = applyChapters(reading, list(4, closed(1), closed(2), open(3)));
		expect(state).toMatchObject({ viewedChapter: 3, openedFrom: "end", story: EMPTY_WINDOW });
	});

	it("a second snapshot does not take away who chose a closed one", () => {
		const again = snapshot({
			headSeq: 105,
			chapters: three,
			story: { chapterNumber: 3, page: page([event(105, 3)]) },
		});
		const asked = requestChapter(onThree(), 1);
		expect(applySnapshot(asked, again)).toBe(asked);
		const reading = chapterLoaded(asked, 1, page([event(2), event(3)], { hasMoreAfter: true }));
		expect(applySnapshot(reading, again)).toBe(reading);
	});

	it("a slow second snapshot never hides a message that came while the person changed session (WR-01)", () => {
		const again = snapshot({
			chapters: three,
			story: { chapterNumber: 3, page: page([event(99, 3), event(100, 3)]) },
		});
		// 101 is of the open session, dropped while Sessão 1 is on screen: Sessão 3 loads it again.
		const away = receiveEvents(requestChapter(onThree(), 1), [event(101, 3)]);
		const back = applySnapshot(requestChapter(away, 3), again);
		const state = chapterLoaded(back, 3, page([event(99, 3), event(100, 3), event(101, 3)]));
		expect(seqs(state.story)).toEqual([99, 100, 101]);
	});

	it("nor one of a session that was reopened while its page was loading (WR-01)", () => {
		const reopened = list(4, open(1));
		const before = opened({ chapters: list(3, closed(1)), story: null });
		const asked = applyChapters(requestChapter(before, 1), reopened);
		const live = receiveEvents(asked, [event(102)]);
		const again = snapshot({
			headSeq: 102,
			chapters: reopened,
			story: { chapterNumber: 1, page: page([event(100), event(102)]) },
		});
		// The page was read before 102 was written.
		const state = chapterLoaded(applySnapshot(live, again), 1, page([event(100)]));
		expect(seqs(state.story)).toEqual([100, 102]);
	});

	it("a reload lands on the current one again, at its end (Phase 2 D-33)", () => {
		const reading = chapterLoaded(requestChapter(onThree(), 1), 1, page([event(2)]));
		const next = snapshot({
			headSeq: 2000,
			chapters: three,
			story: { chapterNumber: 3, page: page([event(2000, 3)]) },
		});
		expect(applySnapshot(beginReload(reading), next)).toMatchObject({
			viewedChapter: 3,
			openedFrom: "end",
		});
	});
});

describe("older pages (Phase 2 D-13)", () => {
	/** The end of Sessão 1: rows 51 to 53 on screen, older ones not loaded. */
	const window = page([event(51), event(52), event(53)], { hasMoreBefore: true });
	const start = () => opened({ story: { chapterNumber: 1, page: window } });

	it("go before the window, which now starts at their first row", () => {
		const state = applyOlderPage(
			start(),
			"story",
			1,
			page([event(3), event(50)], { hasMoreBefore: true, hasMoreAfter: true }),
		);
		expect(seqs(state.story)).toEqual([3, 50, 51, 52, 53]);
		expect(state.story).toMatchObject({
			hasMoreBefore: true,
			hasMoreAfter: false,
			beforeCursor: 3,
			afterCursor: 53,
		});
		expect(state.conversation).toEqual(start().conversation);
	});

	it("never move the sync cursor", () => {
		expect(applyOlderPage(start(), "story", 1, page([event(3)])).syncedThrough).toBe(100);
	});

	it("the last one ends the search, even if it comes empty", () => {
		const last = applyOlderPage(start(), "story", 1, page([event(3)]));
		expect(last.story).toMatchObject({ hasMoreBefore: false, beforeCursor: 3 });
		expect(pageCursor(last, "story", 1, "older")).toBeNull();
		const empty = applyOlderPage(start(), "story", 1, page([]));
		expect(empty.story).toMatchObject({ hasMoreBefore: false, beforeCursor: 51 });
	});

	it("of another chapter, or for a window that already starts at the beginning, change nothing", () => {
		const state = start();
		expect(applyOlderPage(state, "story", 2, page([event(3, 2)]))).toBe(state);
		const missing = requestChapter(state, 1);
		expect(applyOlderPage(missing, "story", 1, page([event(3)]))).toBe(missing);
		const whole = opened();
		expect(applyOlderPage(whole, "story", 1, page([event(3)]))).toBe(whole);
	});

	it("a live event goes on being added after them", () => {
		const older = applyOlderPage(start(), "story", 1, page([event(3)]));
		expect(seqs(receiveEvents(older, [event(101)]).story)).toEqual([3, 51, 52, 53, 101]);
	});

	it("pageCursor asks before the first row, only while there is more", () => {
		expect(pageCursor(start(), "story", 1, "older")).toBe(51);
		expect(pageCursor(start(), "story", 1, "newer")).toBeNull();
		expect(pageCursor(start(), "story", 2, "older")).toBeNull();
		expect(pageCursor(opened(), "story", 1, "older")).toBeNull();
		expect(pageCursor(emptyFeedState, "story", null, "older")).toBeNull();
	});
});

describe("newer pages of a session read from its beginning (Phase 2 D-13)", () => {
	const reopened = list(2, open(1));
	/** Sessão 1 read from its beginning: rows 2 and 3 on screen, more to come. */
	const start = () => {
		const chosen = requestChapter(opened({ chapters: list(1, closed(1)), story: null }), 1);
		return chapterLoaded(chosen, 1, page([event(2), event(3)], { hasMoreAfter: true }));
	};

	it("go after the window, which now ends at their last row", () => {
		const next = page([event(4), event(5)], { hasMoreBefore: true, hasMoreAfter: true });
		const state = applyNewerPage(start(), 1, next);
		expect(seqs(state.story)).toEqual([2, 3, 4, 5]);
		expect(state.story).toMatchObject({
			hasMoreBefore: false,
			hasMoreAfter: true,
			beforeCursor: 2,
			afterCursor: 5,
		});
		expect(state.syncedThrough).toBe(100);
		expect(pageCursor(state, "story", 1, "newer")).toBe(5);
	});

	it("live events wait for the last page, and then follow the older ones, each once", () => {
		const live = receiveEvents(applyChapters(start(), reopened), [event(101), event(102)]);
		expect(seqs(live.story)).toEqual([2, 3]);

		const middle = applyNewerPage(live, 1, page([event(4)], { hasMoreAfter: true }));
		expect(seqs(middle.story)).toEqual([2, 3, 4]);
		expect(pendingSeqs(middle)).toEqual([101, 102]);

		// The last page was read after 101 was written: it has it too.
		const state = applyNewerPage(middle, 1, page([event(5), event(101)]));
		expect(seqs(state.story)).toEqual([2, 3, 4, 5, 101, 102]);
		expect(state.pending).toEqual([]);
		expect(pageCursor(state, "story", 1, "newer")).toBeNull();
		expect(seqs(receiveEvents(state, [event(103)]).story)?.at(-1)).toBe(103);
	});

	it("keep waiting what belongs to a chapter the client does not know yet", () => {
		const live = receiveEvents(start(), [event(101, 2)]);
		expect(pendingSeqs(applyNewerPage(live, 1, page([event(4)])))).toEqual([101]);
	});

	it("an empty last one ends the search", () => {
		const state = applyNewerPage(start(), 1, page([]));
		expect(state.story).toMatchObject({ hasMoreAfter: false, afterCursor: 3 });
	});

	it("of another chapter, or for a window that reaches the end, change nothing", () => {
		const state = start();
		expect(applyNewerPage(state, 2, page([event(4, 2)]))).toBe(state);
		const whole = opened();
		expect(applyNewerPage(whole, 1, page([event(101)]))).toBe(whole);
	});
});

describe("older pages of the Conversa (FEED-03, Phase 2 D-13)", () => {
	it("go before its window and leave the story alone, whatever session is on screen", () => {
		const start = opened({
			conversation: page([event(60, null), event(61, null)], { hasMoreBefore: true }),
		});
		expect(pageCursor(start, "conversation", null, "older")).toBe(60);
		expect(pageCursor(start, "conversation", null, "newer")).toBeNull();
		const state = applyOlderPage(start, "conversation", null, page([event(1, null)]));
		expect(seqs(state.conversation)).toEqual([1, 60, 61]);
		expect(state.conversation?.hasMoreBefore).toBe(false);
		expect(state.story).toEqual(start.story);
	});
});

/** The edit `seq` of the message `target`, in the same chapter as the message. */
function edit(seq: number, target: number, chapterNumber: number | null = 1): TableEvent {
	const type = "message.edited" as const;
	return { ...event(seq, chapterNumber), type, targetSeq: target };
}

describe("edits (FEED-05)", () => {
	const older = (events: TableEvent[], overrides: Partial<FeedPage> = {}) =>
		page(events, { hasMoreAfter: true, ...overrides });
	/** Sessão 1 with an older page left to load. */
	const withMoreBefore = () =>
		opened({
			story: {
				chapterNumber: 1,
				page: page([event(99), event(100)], { hasMoreBefore: true }),
			},
		});

	it("goes into the window that holds its message, in the story and in the Conversa", () => {
		const state = receiveEvents(opened(), [edit(101, 99), edit(102, 1, null)]);
		expect(seqs(state.story)).toEqual([99, 100, 101]);
		expect(seqs(state.conversation)).toEqual([1, 102]);
		expect(state.pending).toEqual([]);
	});

	it("leaves the flags and the cursors of the window as they were", () => {
		const before = withMoreBefore();
		const { story } = receiveEvents(before, [edit(101, 99)]);
		expect({ ...story, events: [] }).toEqual({ ...before.story, events: [] });
	});

	it("applies to a message on screen even when the window does not reach the end (Pitfall 3)", () => {
		const reading = opened({
			story: { chapterNumber: 1, page: page([event(10), event(11)], { hasMoreAfter: true }) },
		});
		const state = receiveEvents(reading, [event(101), edit(102, 10)]);
		expect(seqs(state.story)).toEqual([10, 11, 102]);
		expect(pendingSeqs(state)).toEqual([101]);
	});

	it("keeps only the newest edit of each message, on screen and waiting", () => {
		const onScreen = receiveEvents(opened(), [edit(101, 99), edit(103, 99), edit(102, 100)]);
		expect(seqs(onScreen.story)).toEqual([99, 100, 102, 103]);
		// A late copy of an older one changes nothing.
		expect(seqs(receiveEvents(onScreen, [edit(101, 99)]).story)).toEqual([99, 100, 102, 103]);

		const waiting = receiveEvents(withMoreBefore(), [edit(101, 5), edit(102, 6)]);
		expect(pendingSeqs(waiting)).toEqual([101, 102]);
		expect(pendingSeqs(receiveEvents(waiting, [edit(103, 5)]))).toEqual([102, 103]);
	});

	it("arriving before its message, it waits for the older page and applies to it", () => {
		const waiting = receiveEvents(withMoreBefore(), [edit(101, 97)]);
		expect(seqs(waiting.story)).toEqual([99, 100]);
		expect(pendingSeqs(waiting)).toEqual([101]);
		// The page was read before the edit, so it does not have it.
		const loaded = applyOlderPage(waiting, "story", 1, older([event(97), event(98)]));
		expect(seqs(loaded.story)).toEqual([97, 98, 99, 100, 101]);
		expect(loaded.pending).toEqual([]);
	});

	it("the same for an older page of the Conversa", () => {
		const start = opened({ conversation: page([event(50, null)], { hasMoreBefore: true }) });
		const waiting = receiveEvents(start, [edit(101, 40, null)]);
		expect(pendingSeqs(waiting)).toEqual([101]);
		const loaded = applyOlderPage(waiting, "conversation", null, older([event(40, null)]));
		expect(seqs(loaded.conversation)).toEqual([40, 50, 101]);
		expect(loaded.pending).toEqual([]);
	});

	it("goes on waiting while the pages do not bring its message", () => {
		const waiting = receiveEvents(withMoreBefore(), [edit(101, 3)]);
		const loaded = applyOlderPage(
			waiting,
			"story",
			1,
			older([event(97), event(98)], { hasMoreBefore: true }),
		);
		expect(pendingSeqs(loaded)).toEqual([101]);
	});

	it("waits for the chapter still loading, and for the next page of one read from its start", () => {
		const table = opened({ chapters: list(1, closed(1), open(2)), story: null });
		const loading = receiveEvents(requestChapter(table, 1), [edit(101, 11), edit(102, 30)]);
		expect(pendingSeqs(loading)).toEqual([101, 102]);
		const first = chapterLoaded(loading, 1, page([event(10), event(11)], { hasMoreAfter: true }));
		expect(seqs(first.story)).toEqual([10, 11, 101]);
		expect(pendingSeqs(first)).toEqual([102]);
		const whole = applyNewerPage(first, 1, page([event(30)], { hasMoreBefore: true }));
		expect(seqs(whole.story)).toEqual([10, 11, 30, 101, 102]);
		expect(whole.pending).toEqual([]);
	});

	it("comes in the same answer as its message, or before it in another one", () => {
		const together = receiveEvents(opened(), [edit(102, 101), event(101)]);
		expect(seqs(together.story)).toEqual([99, 100, 101, 102]);
		// Live edit first, then the catch-up page with the message.
		const live = receiveEvents(opened(), [edit(102, 101)]);
		expect(pendingSeqs(live)).toEqual([102]);
		const caughtUp = applyCatchUp(live, catchUpPage([event(101), edit(102, 101)]));
		expect(seqs(caughtUp.story)).toEqual([99, 100, 101, 102]);
		expect(caughtUp.pending).toEqual([]);
	});

	it("a page with a newer edit than the one that waited wins", () => {
		const waiting = receiveEvents(withMoreBefore(), [edit(101, 97)]);
		const loaded = applyOlderPage(waiting, "story", 1, older([event(97), edit(103, 97)]));
		expect(seqs(loaded.story)).toEqual([97, 99, 100, 103]);
	});

	it("before the first snapshot it waits; what the snapshot already read is dropped", () => {
		const early = receiveEvents(emptyFeedState, [edit(90, 5), edit(101, 100), edit(102, 7)]);
		const state = applySnapshot(early, snapshot());
		expect(seqs(state.story)).toEqual([99, 100, 101]);
		expect(pendingSeqs(state)).toEqual([102]);
	});

	it("of a chapter that is not on screen is dropped: opening it reads the text as it is", () => {
		const table = opened({ chapters: list(1, closed(1), open(2)) });
		const state = receiveEvents({ ...table, viewedChapter: 2 }, [edit(101, 5, 1)]);
		expect(state.pending).toEqual([]);
		expect(requestChapter(receiveEvents(table, [edit(101, 5)]), 2).pending).toEqual([]);
	});
});

describe("storyEndLoaded (UI-SPEC Botão flutuante da lista, Fim não carregado)", () => {
	const reopenedOne = list(3, open(1), closed(2));
	/** Sessão 1 read from its beginning: 10 to 12 of a long one (cursor 100). */
	const fromStart = (): FeedState =>
		chapterLoaded(
			requestChapter(opened({ chapters: list(3, closed(1), closed(2)) }), 1),
			1,
			page([event(10), event(11), event(12)], { hasMoreAfter: true }),
		);
	const end = (events: TableEvent[], overrides: Partial<FeedPage> = {}) =>
		page(events, { hasMoreBefore: true, ...overrides });

	it("the last page takes the place of the window, without the middle, and it opens at its end", () => {
		const state = storyEndLoaded(fromStart(), 1, end([event(90), event(91)]));
		expect(seqs(state.story)).toEqual([90, 91]);
		expect(state.story).toMatchObject({
			hasMoreBefore: true,
			hasMoreAfter: false,
			beforeCursor: 90,
			afterCursor: 91,
		});
		expect(state.openedFrom).toBe("end");
		expect(state.conversation).toEqual(fromStart().conversation);
		// What is in the middle is asked for going up, from the new beginning.
		expect(pageCursor(state, "story", 1, "older")).toBe(90);
		const grown = applyOlderPage(state, "story", 1, page([event(89)], { hasMoreBefore: true }));
		expect(seqs(grown.story)).toEqual([89, 90, 91]);
	});

	it("changes nothing for another session, or while the one on screen has no window", () => {
		const reading = fromStart();
		expect(storyEndLoaded(reading, 2, end([event(50, 2)]))).toBe(reading);
		const loading = requestChapter(reading, 1);
		expect(storyEndLoaded(loading, 1, end([event(91)]))).toBe(loading);
	});

	it("live messages that waited enter at the end, once", () => {
		const live = receiveEvents(applyChapters(fromStart(), reopenedOne), [event(101), event(102)]);
		expect(pendingSeqs(live)).toEqual([101, 102]);
		// The server read the page after it stored 101.
		const state = storyEndLoaded(live, 1, end([event(91), event(101)]));
		expect(seqs(state.story)).toEqual([91, 101, 102]);
		expect(state.pending).toEqual([]);
	});

	it("an edit made while the page was on its way, of a message in both windows, is not lost", () => {
		// 12 is in the old window, so the edit went there and nothing waits.
		const live = receiveEvents(fromStart(), [edit(101, 12)]);
		expect(live.pending).toEqual([]);
		const state = storyEndLoaded(live, 1, end([event(12), event(13)]));
		expect(seqs(state.story)).toEqual([12, 13, 101]);
		expect(state.pending).toEqual([]);
	});

	it("nor one of a message left in the middle: it waits for the page that brings the message", () => {
		const live = receiveEvents(fromStart(), [edit(101, 11)]);
		const state = storyEndLoaded(live, 1, end([event(90)]));
		expect(seqs(state.story)).toEqual([90]);
		expect(pendingSeqs(state)).toEqual([101]);
		const grown = applyOlderPage(state, "story", 1, page([event(11)], { hasMoreBefore: true }));
		expect(seqs(grown.story)).toEqual([11, 90, 101]);
	});

	it("the newest edit wins, whether the page or the old window has it", () => {
		const live = receiveEvents(fromStart(), [edit(101, 12)]);
		expect(seqs(storyEndLoaded(live, 1, end([event(12), edit(103, 12)])).story)).toEqual([12, 103]);
		expect(seqs(storyEndLoaded(live, 1, end([event(12), edit(99, 12)])).story)).toEqual([12, 101]);
	});

	it("live messages that already followed a window that got to the end meanwhile stay", () => {
		const waiting = applyChapters(fromStart(), reopenedOne);
		const complete = applyNewerPage(waiting, 1, page([event(13), event(14)]));
		const live = receiveEvents(complete, [event(101)]);
		expect(seqs(live.story)).toEqual([10, 11, 12, 13, 14, 101]);
		// Read before 101 was written.
		const state = storyEndLoaded(live, 1, end([event(13), event(14)]));
		expect(seqs(state.story)).toEqual([13, 14, 101]);
	});
});

describe("pageQuerySchema", () => {
	it("takes nothing, from=start, or one seq to go on from", () => {
		expect(pageQuerySchema.parse({})).toEqual({});
		expect(pageQuerySchema.parse({ from: "start" })).toEqual({ from: "start" });
		expect(pageQuerySchema.parse({ before: "12" })).toEqual({ before: 12 });
		expect(pageQuerySchema.parse({ after: "0" })).toEqual({ after: 0 });
	});

	it.each([
		{ from: "end" },
		{ from: "" },
		{ form: "start" },
		{ before: "" },
		{ before: "1.5" },
		{ after: "-1" },
		{ after: "9007199254740993" },
		{ before: "9", after: "1" },
		{ before: "9", from: "start" },
		{ after: "9", from: "start" },
	])("refuses %j", (query) => {
		expect(pageQuerySchema.safeParse(query).success).toBe(false);
	});
});

describe("the pure functions never change their input", () => {
	it("works on frozen state, events, lists and snapshots", () => {
		const start = deepFreeze(receiveEvents(opened(), [event(102, 2)]));
		const events = deepFreeze([event(103), event(104, null), edit(105, 100), edit(106, 5)]);
		const chapters = deepFreeze(list(2, closed(1), open(2)));
		const next = deepFreeze(snapshot({ headSeq: 103 }));
		expect(() => {
			receiveEvents(start, events);
			applyChapters(start, chapters);
			applySnapshot(start, next);
			applyCatchUp(start, deepFreeze(catchUpPage([event(103), event(104, null)])));
			advanceCursor(start, 200);
			beginReload(start);
			chapterLoaded(requestChapter(start, 1), 1, deepFreeze(page([event(99)])));
			const window = page([event(99)], { hasMoreBefore: true });
			const cut = deepFreeze(opened({ story: { chapterNumber: 1, page: window } }));
			applyOlderPage(cut, "story", 1, deepFreeze(page([event(98)])));
			const fromStart = page([event(2)], { hasMoreAfter: true });
			const waiting = deepFreeze(
				receiveEvents(opened({ story: { chapterNumber: 1, page: fromStart } }), [event(101)]),
			);
			applyNewerPage(waiting, 1, deepFreeze(page([event(3)])));
			const edited = deepFreeze(receiveEvents(waiting, [edit(102, 2)]));
			storyEndLoaded(edited, 1, deepFreeze(page([event(2)], { hasMoreBefore: true })));
		}).not.toThrow();
	});
});
