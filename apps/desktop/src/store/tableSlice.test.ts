import type { ChapterList, FeedPage, Seat, Snapshot, TableEvent } from "@rpg/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, getChapterPage, getConversationPage, getSnapshot } from "@/services/api";
import { getLastTableId } from "@/services/prefs";
import { makeStore } from "./store";
import {
	catchUpApplied,
	chaptersUpdated,
	conversationRead,
	conversationToRead,
	conversationUnreadLabel,
	eventsReceived,
	feedReloadStarted,
	loadPage,
	loadStoryEnd,
	openTable,
	presenceChanged,
	seatsUpdated,
	showChapter,
	snapshotLoaded,
	storyEndCancelled,
	syncAdvanced,
	tableReducer,
	tableRefused,
	type TableState,
} from "./tableSlice";
import {
	makeCatchUpPage,
	makeChapter,
	makeChapterList,
	makeEvent,
	makePage,
	makeSeat,
	makeSeatList,
	makeSnapshot,
} from "@/test/fixtures";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, getSnapshot: vi.fn(), getChapterPage: vi.fn(), getConversationPage: vi.fn() };
});

const getSnapshotMock = vi.mocked(getSnapshot);
const getChapterPageMock = vi.mocked(getChapterPage);
const getConversationPageMock = vi.mocked(getConversationPage);

const A = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const B = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

const seatA: Seat = makeSeat({ id: "gm-a" });
const seatB: Seat = makeSeat({ id: "gm-b", displayName: "Ana" });

function event(seq: number, seatId = "gm-a"): TableEvent {
	return makeEvent({ seq, seatId, body: `#${seq}`, createdAt: seq });
}

function snapshotOf(
	tableId: string,
	seqs: number[],
	seat = seatA,
	chapters: ChapterList = makeChapterList(),
): Snapshot {
	return makeSnapshot({
		table: { id: tableId, name: `Mesa ${tableId.slice(0, 4)}`, createdAt: 1 },
		mySeatId: seat.id,
		seats: makeSeatList([seat]),
		events: seqs.map((seq) => event(seq, seat.id)),
		chapters,
	});
}

const pending = (tableId: string) => openTable.pending("request", tableId);
const seqsOf = (state: TableState) => state.feed.story?.events.map((e) => e.seq);

function reduce(...actions: Parameters<typeof tableReducer>[1][]): TableState {
	return actions.reduce(tableReducer, tableReducer(undefined, { type: "init" }));
}

describe("tableSlice: events before the first snapshot (CR-52)", () => {
	it("keeps the events the socket pushed while the first snapshot was loading", () => {
		const state = reduce(
			pending(A),
			eventsReceived({ tableId: A, events: [event(5)] }),
			snapshotLoaded(snapshotOf(A, [1, 2, 3, 4])),
		);
		expect(seqsOf(state)).toEqual([1, 2, 3, 4, 5]);
		expect(state.status).toBe("ready");
		expect(state.tableId).toBe(A);
	});
});

describe("tableSlice: answers for another table (CR-51)", () => {
	it("drops a late snapshot of the table the person left", () => {
		const state = reduce(
			pending(A),
			pending(B),
			snapshotLoaded(snapshotOf(B, [1, 2], seatB)),
			snapshotLoaded(snapshotOf(A, [1, 2, 3])),
		);
		expect(state.tableId).toBe(B);
		expect(state.table?.id).toBe(B);
		expect(state.mySeatId).toBe("gm-b");
		expect(state.feed.story?.events).toEqual([event(1, "gm-b"), event(2, "gm-b")]);
	});

	it("drops events, seats and presence pushed for another table", () => {
		const state = reduce(
			pending(B),
			snapshotLoaded(snapshotOf(B, [1], seatB)),
			eventsReceived({ tableId: A, events: [event(1), event(2)] }),
			seatsUpdated({ tableId: A, seats: makeSeatList([seatA], 9) }),
			presenceChanged({ tableId: A, online: ["gm-a"] }),
		);
		expect(state.feed.story?.events).toEqual([event(1, "gm-b")]);
		expect(state.seats).toEqual([seatB]);
		expect(state.online).toEqual([]);
	});

	it("ignores a failed open of a table the person already left", () => {
		const state = reduce(
			pending(A),
			pending(B),
			snapshotLoaded(snapshotOf(B, [1], seatB)),
			openTable.rejected(null, "request", A, "network"),
		);
		expect(state.status).toBe("ready");
		expect(state.loadError).toBeNull();
	});

	it("still reports a failed open of the table on screen", () => {
		const state = reduce(pending(A), openTable.rejected(null, "request", A, "network"));
		expect(state.status).toBe("error");
		expect(state.loadError).toBe("network");
	});
});

describe("a failed openTable after the socket loaded the table (WR-55)", () => {
	it("keeps the loaded table instead of showing the error", () => {
		const state = reduce(
			pending(A),
			snapshotLoaded(snapshotOf(A, [1, 2])),
			openTable.rejected(null, "request", A, "network"),
		);
		expect(state.status).toBe("ready");
		expect(state.loadError).toBeNull();
		expect(seqsOf(state)).toEqual([1, 2]);
	});

	const failed = openTable.rejected(null, "request", A, "network");
	const caughtUp = catchUpApplied({
		tableId: A,
		page: makeCatchUpPage({ events: [event(3)], mySeatId: "gm-a" }),
	});
	it.each([
		["after", [caughtUp, failed]],
		["before", [failed, caughtUp]],
	])(
		"on a return visit, a failure %s the catch-up keeps the table too (WR-02)",
		(_when, answers) => {
			const state = reduce(
				pending(A),
				snapshotLoaded(snapshotOf(A, [1, 2])),
				pending(A),
				...answers,
			);
			expect(state).toMatchObject({ status: "ready", loadError: null });
			expect(seqsOf(state)).toEqual([1, 2, 3]);
		},
	);

	it("a catch-up page with no snapshot under it does not make the table ready (WR-02)", () => {
		expect(reduce(pending(A), caughtUp).status).toBe("loading");
	});
});

describe("openTable thunk (CR-51, D-13)", () => {
	beforeEach(() => {
		getSnapshotMock.mockReset();
	});

	it("does not make a table the person already left the last opened one", async () => {
		let resolveA: (snapshot: Snapshot) => void = () => {};
		getSnapshotMock.mockImplementation((tableId) =>
			tableId === A
				? new Promise<Snapshot>((resolve) => {
						resolveA = resolve;
					})
				: Promise.resolve(snapshotOf(B, [1], seatB)),
		);
		const store = makeStore();
		const openingA = store.dispatch(openTable(A));
		await store.dispatch(openTable(B));
		resolveA(snapshotOf(A, [1, 2, 3]));
		await openingA;

		expect(store.getState().table.table?.id).toBe(B);
		expect(getLastTableId()).toBe(B);
	});

	it("a final refusal ends the table like one on the socket; other failures do not", async () => {
		const store = makeStore();
		getSnapshotMock.mockResolvedValueOnce(snapshotOf(A, [1]));
		await store.dispatch(openTable(A));
		getSnapshotMock.mockRejectedValueOnce(new ApiError("internal"));
		await store.dispatch(openTable(A));
		expect(store.getState().table).toMatchObject({ loadError: "internal", refused: false });
		expect(seqsOf(store.getState().table)).toEqual([1]);

		getSnapshotMock.mockRejectedValueOnce(new ApiError("seat_moved"));
		await store.dispatch(openTable(A));
		expect(store.getState().table).toMatchObject({ loadError: "seat_moved", refused: true });
		expect(seqsOf(store.getState().table)).toBeUndefined();
	});

	it("still opens the table when remembering it fails (WR-55)", async () => {
		getSnapshotMock.mockResolvedValue(snapshotOf(A, [1]));
		vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
			throw new DOMException("full", "QuotaExceededError");
		});
		const store = makeStore();
		const result = await store.dispatch(openTable(A));
		vi.restoreAllMocks();

		expect(result.meta.requestStatus).toBe("fulfilled");
		expect(store.getState().table.status).toBe("ready");
	});
});

describe("tableSlice: chapter lists ordered by revision (Phase 2 D-35)", () => {
	const open1 = makeChapter({ number: 1, closedAt: null });
	const closed1 = makeChapter({ number: 1, closedAt: 5 });
	const open2 = makeChapter({ number: 2, openedAt: 5, closedAt: null });

	it("keeps the list a snapshot carries", () => {
		const state = reduce(
			pending(A),
			snapshotLoaded(snapshotOf(A, [1], seatA, makeChapterList([open1], 1))),
		);
		expect(state.feed.chapters).toEqual([open1]);
		expect(state.feed.chaptersRevision).toBe(1);
	});

	it("keeps a revision 2 push when a snapshot with revision 1 arrives after it", () => {
		const state = reduce(
			pending(A),
			chaptersUpdated({ tableId: A, chapters: makeChapterList([closed1, open2], 2) }),
			snapshotLoaded(snapshotOf(A, [1], seatA, makeChapterList([open1], 1))),
		);
		expect(state.feed.chapters).toEqual([closed1, open2]);
		expect(state.feed.chaptersRevision).toBe(2);
	});

	it("changes nothing for an equal revision", () => {
		const state = reduce(
			pending(A),
			chaptersUpdated({ tableId: A, chapters: makeChapterList([open1], 1) }),
			chaptersUpdated({ tableId: A, chapters: makeChapterList([closed1], 1) }),
		);
		expect(state.feed.chapters).toEqual([open1]);
	});

	it("takes a higher revision and drops a list of another table", () => {
		const state = reduce(
			pending(A),
			chaptersUpdated({ tableId: A, chapters: makeChapterList([open1], 1) }),
			chaptersUpdated({ tableId: B, chapters: makeChapterList([closed1, open2], 9) }),
			chaptersUpdated({ tableId: A, chapters: makeChapterList([closed1, open2], 2) }),
		);
		expect(state.feed.chapters).toEqual([closed1, open2]);
		expect(state.feed.chaptersRevision).toBe(2);
	});

	it("a new title is not undone by a late answer or by a late read (Phase 2 D-35)", () => {
		const titled = { ...open1, title: "O porão" };
		const state = reduce(
			pending(A),
			snapshotLoaded(snapshotOf(A, [1], seatA, makeChapterList([open1], 1))),
			chaptersUpdated({ tableId: A, chapters: makeChapterList([titled], 2) }),
			chaptersUpdated({ tableId: A, chapters: makeChapterList([open1], 1) }),
			snapshotLoaded(snapshotOf(A, [1], seatA, makeChapterList([open1], 1))),
			catchUpApplied({
				tableId: A,
				page: makeCatchUpPage({
					headSeq: 1,
					mySeatId: "gm-a",
					chapters: makeChapterList([open1], 1),
				}),
			}),
		);
		expect(state.feed.chapters).toEqual([titled]);
		expect(state.feed.chaptersRevision).toBe(2);
	});

	it("starts empty with no revision for a new table", () => {
		const state = reduce(
			pending(A),
			chaptersUpdated({ tableId: A, chapters: makeChapterList([open1], 3) }),
			pending(B),
		);
		expect(state.feed.chapters).toEqual([]);
		expect(state.feed.chaptersRevision).toBeNull();
	});
});

describe("tableSlice: seat lists ordered by revision (Phase 2 D-35)", () => {
	const named = (displayName: string) => [{ ...seatA, displayName }];

	it("takes a higher revision and ignores an equal or lower one", () => {
		const state = reduce(
			pending(A),
			snapshotLoaded(snapshotOf(A, [1])),
			seatsUpdated({ tableId: A, seats: makeSeatList(named("Bea Mestra"), 2) }),
			seatsUpdated({ tableId: A, seats: makeSeatList(named("Outra"), 2) }),
			seatsUpdated({ tableId: A, seats: makeSeatList(named("Velha"), 1) }),
		);
		expect(state.seats.map((seat) => seat.displayName)).toEqual(["Bea Mestra"]);
		expect(state.seatsRevision).toBe(2);
	});

	it("numbers repeated names, and stops when one of them changes (WR-04)", () => {
		const twins = (second: string) => [
			makeSeat({ id: "ana-1", displayName: "Ana" }),
			makeSeat({ id: "ana-2", displayName: second }),
		];
		const names = (state: TableState) => state.seats.map((seat) => seat.displayName);
		const both = reduce(
			pending(A),
			seatsUpdated({ tableId: A, seats: makeSeatList(twins("Ana"), 1) }),
		);
		expect(names(both)).toEqual(["Ana (1)", "Ana (2)"]);
		const renamed = seatsUpdated({ tableId: A, seats: makeSeatList(twins("Bia"), 2) });
		expect(names(tableReducer(both, renamed))).toEqual(["Ana", "Bia"]);
	});

	it("keeps the names of a revision 3 push when a snapshot with revision 2 arrives after it", () => {
		const state = reduce(
			pending(A),
			seatsUpdated({ tableId: A, seats: makeSeatList(named("Bea Mestra"), 3) }),
			snapshotLoaded({ ...snapshotOf(A, [1]), seats: makeSeatList(named("Bea"), 2) }),
		);
		expect(state.seats.map((seat) => seat.displayName)).toEqual(["Bea Mestra"]);
		expect(state.seatsRevision).toBe(3);
	});

	it("leaves feed, seats and mySeatId as they were for a second snapshot, older or newer", () => {
		const before = reduce(pending(A), snapshotLoaded(snapshotOf(A, [1, 2, 3])));
		const newer = { ...snapshotOf(A, [1, 2, 3, 4]), mySeatId: "other-seat" };
		expect(tableReducer(before, snapshotLoaded(newer))).toEqual(before);
		const late = { ...snapshotOf(A, [1, 2]), mySeatId: "old-seat" };
		const after = tableReducer(before, snapshotLoaded(late));
		expect(after.feed).toEqual(before.feed);
		expect(after.seats).toEqual(before.seats);
		expect(after.mySeatId).toBe("gm-a");
	});

	it("starts with no revision for a new table", () => {
		const state = reduce(pending(A), snapshotLoaded(snapshotOf(A, [1])), pending(B));
		expect(state.seats).toEqual([]);
		expect(state.seatsRevision).toBeNull();
	});
});

describe("tableSlice: catch-up (FEED-08, Phase 2 D-27, D-33)", () => {
	const loaded = () => [pending(A), snapshotLoaded(snapshotOf(A, [1, 2, 3]))] as const;
	const missed = (seqs: number[], overrides = {}) =>
		makeCatchUpPage({ events: seqs.map((seq) => event(seq)), mySeatId: "gm-a", ...overrides });
	const named = (displayName: string, revision: number) =>
		makeSeatList([{ ...seatA, displayName }], revision);

	it("a page brings events, lists and the cursor", () => {
		const page = missed([4, 5], { seats: named("Bea Mestra", 2) });
		const state = reduce(...loaded(), catchUpApplied({ tableId: A, page }));
		expect(seqsOf(state)).toEqual([1, 2, 3, 4, 5]);
		expect(state.feed.syncedThrough).toBe(5);
		expect(state.seats[0]!.displayName).toBe("Bea Mestra");
	});

	it("an older seat list in a page does not replace a newer push", () => {
		const page = missed([4], { seats: named("Velha", 2) });
		const state = reduce(
			...loaded(),
			seatsUpdated({ tableId: A, seats: named("Bea Mestra", 3) }),
			catchUpApplied({ tableId: A, page }),
		);
		expect(state.seats[0]!.displayName).toBe("Bea Mestra");
	});

	it("syncAdvanced moves the cursor forward only", () => {
		const state = reduce(
			...loaded(),
			syncAdvanced({ tableId: A, through: 8 }),
			syncAdvanced({ tableId: A, through: 6 }),
		);
		expect(state.feed.syncedThrough).toBe(8);
	});

	it("after feedReloadStarted the screen stays and the next snapshot replaces it", () => {
		const before = reduce(...loaded(), feedReloadStarted({ tableId: A }));
		expect(seqsOf(before)).toEqual([1, 2, 3]);
		expect(before.status).toBe("ready");
		expect(before.seats).toEqual([seatA]);
		const after = tableReducer(
			before,
			snapshotLoaded({ ...snapshotOf(A, [2]), seats: named("De novo", 0) }),
		);
		expect(seqsOf(after)).toEqual([2]);
		expect(after.seats[0]!.displayName).toBe("De novo");
	});

	it("counts an opening for the first snapshot and for each reload, not for later ones", () => {
		const first = reduce(...loaded());
		expect(first.feedOpening).toBe(1);
		const again = tableReducer(first, snapshotLoaded(snapshotOf(A, [1, 2, 3, 4])));
		expect(again.feedOpening).toBe(1);
		const reloading = tableReducer(again, feedReloadStarted({ tableId: A }));
		expect(tableReducer(reloading, snapshotLoaded(snapshotOf(A, [9]))).feedOpening).toBe(2);
	});

	it("tableRefused shows the table error, for the table on screen only", () => {
		const before = reduce(...loaded());
		const refused = tableReducer(before, tableRefused({ tableId: A, code: "not_member" }));
		expect(refused).toMatchObject({ status: "error", loadError: "not_member" });
		expect(tableReducer(before, tableRefused({ tableId: B, code: "not_member" }))).toBe(before);
	});

	it("tableRefused leaves only the table's name: no message, seat or presence (T-02-15-02)", () => {
		const refused = reduce(
			...loaded(),
			presenceChanged({ tableId: A, online: ["gm-a"] }),
			tableRefused({ tableId: A, code: "seat_moved" }),
		);
		const { table, tableId, ...rest } = refused;
		expect(table?.name).toBe(`Mesa ${A.slice(0, 4)}`);
		expect(tableId).toBe(A);
		const {
			status,
			loadError,
			refused: flag,
			...empty
		} = tableReducer(undefined, { type: "init" });
		expect([status, loadError, flag]).toEqual(["idle", null, false]);
		expect(rest).toMatchObject({ status: "error", loadError: "seat_moved", refused: true });
		expect(rest).toMatchObject({ feed: empty.feed, seats: [], online: [], mySeatId: null });
	});

	it("an answer read with the lost seat and late on its way brings nothing back", () => {
		const refused = reduce(...loaded(), tableRefused({ tableId: A, code: "seat_moved" }));
		const late = [
			snapshotLoaded(snapshotOf(A, [1, 2, 3])),
			catchUpApplied({ tableId: A, page: missed([4]) }),
			eventsReceived({ tableId: A, events: [event(5)] }),
			seatsUpdated({ tableId: A, seats: makeSeatList([seatA], 99) }),
			openTable.rejected(null, "request", A, "network"),
		].reduce(tableReducer, refused);
		expect(late).toBe(refused);

		// Opening it again is a fresh start: joining with the invite gives a new seat.
		const again = [pending(A), snapshotLoaded(snapshotOf(A, [1]))].reduce(tableReducer, refused);
		expect(again).toMatchObject({ status: "ready", loadError: null, refused: false });
		expect(seqsOf(again)).toEqual([1]);
	});

	it("ignores all of them for another table", () => {
		const before = reduce(...loaded());
		const state = [
			catchUpApplied({ tableId: B, page: missed([4]) }),
			syncAdvanced({ tableId: B, through: 9 }),
			feedReloadStarted({ tableId: B }),
		].reduce(tableReducer, before);
		expect(state).toBe(before);
	});
});

describe("tableSlice: how far I read the Conversa (FEED-03, Phase 2 D-29)", () => {
	const talk = (seq: number, seatId = "p1") =>
		makeEvent({ seq, type: "ooc", seatId, body: `#${seq}`, chapterNumber: null });
	const mesa = (overrides: Partial<Snapshot> & { events?: TableEvent[] } = {}) =>
		snapshotLoaded(
			makeSnapshot({
				table: { id: A, name: "Mesa", createdAt: 1 },
				mySeatId: "gm-a",
				...overrides,
			}),
		);
	const live = (...seqs: number[]) => [
		eventsReceived({ tableId: A, events: seqs.map((seq) => talk(seq)) }),
		syncAdvanced({ tableId: A, through: seqs.at(-1)! }),
	];
	const page = (seqs: number[], cursor: number, unread: number) =>
		catchUpApplied({
			tableId: A,
			page: makeCatchUpPage({
				mySeatId: "gm-a",
				events: seqs.map((seq) => talk(seq)),
				conversationCursor: cursor,
				conversationUnread: unread,
			}),
		});
	/** Two messages, the first one read. */
	const opened = [
		pending(A),
		mesa({ events: [talk(1), talk(2)], conversationCursor: 1, conversationUnread: 1 }),
	];
	const label = (...actions: Parameters<typeof tableReducer>[1][]) =>
		conversationUnreadLabel(reduce(...opened, ...actions));

	it("says nothing until the snapshot arrives, then what the server counted plus live messages", () => {
		expect(conversationUnreadLabel(reduce(pending(A), ...live(3)))).toBeNull();
		expect(label()).toBe("1");
		expect(label(...live(3))).toBe("2");
		expect(label(eventsReceived({ tableId: A, events: [talk(3, "gm-a")] }))).toBe("1");
	});

	it("a message that came live before the snapshot, or the page, is counted once", () => {
		const early = eventsReceived({ tableId: A, events: [talk(2)] });
		expect(conversationUnreadLabel(reduce(pending(A), early, opened[1]!))).toBe("1");
		expect(label(eventsReceived({ tableId: A, events: [talk(5)] }), page([3, 4, 5], 1, 4))).toBe(
			"4",
		);
	});

	it("reading empties it at once, for the table on screen only", () => {
		expect(label(conversationRead({ tableId: A, seq: 2 }))).toBeNull();
		expect(label(conversationRead({ tableId: B, seq: 2 }))).toBe("1");
		expect(label(conversationRead({ tableId: A, seq: 2 }), ...live(3))).toBe("1");
	});

	it("a page counted before the server knew of my reading does not bring it back", () => {
		const read = conversationRead({ tableId: A, seq: 2 });
		expect(label(read, page([], 1, 1))).toBeNull();
		expect(label(read, page([3], 1, 2))).toBe("1");
	});

	it("a reload takes the count of the new snapshot", () => {
		const again = mesa({ headSeq: 2000, conversationCursor: 1, conversationUnread: 10 });
		expect(label(feedReloadStarted({ tableId: A }), again)).toBe("9+");
	});

	it("another seat, or another table, starts from what the server says of it", () => {
		const read = conversationRead({ tableId: A, seq: 2 });
		const other = mesa({
			mySeatId: "p2",
			events: [talk(1), talk(2)],
			conversationCursor: 0,
			conversationUnread: 2,
		});
		expect(label(read, feedReloadStarted({ tableId: A }), other)).toBe("2");
		expect(reduce(...opened, pending(B))).toMatchObject({
			conversationCursor: null,
			unreadBase: null,
		});
	});

	it("what to mark as read is of this table only, and follows the sync cursor", () => {
		const state = reduce(...opened, eventsReceived({ tableId: A, events: [talk(5)] }));
		expect(conversationToRead(state, A)).toBe(2);
		expect(conversationToRead(state, B)).toBeNull();
		// The page looked at the log up to 4; 5 is still ahead of what is known to be complete.
		const synced = tableReducer(state, page([3, 4], 1, 3));
		expect(conversationToRead(synced, A)).toBe(4);
		expect(conversationToRead(reduce(...opened, ...live(3)), A)).toBe(3);
	});
});

describe("showChapter thunk (FEED-06, Phase 2 D-13)", () => {
	const one = makeChapter({ number: 1, closedAt: 5 });
	const two = makeChapter({ number: 2, openedAt: 5 });
	const in2 = (seq: number) => ({ ...event(seq), chapterNumber: 2 });

	/** Page requests the test answers by hand, in the order they were made. */
	function deferredPages() {
		const waiting: { resolve: (page: FeedPage) => void; reject: (error: unknown) => void }[] = [];
		getChapterPageMock.mockImplementation(
			() => new Promise((resolve, reject) => waiting.push({ resolve, reject })),
		);
		return waiting;
	}

	/** Table A on Sessão 2 (open), with Sessão 1 closed. */
	function openOn2() {
		const store = makeStore();
		store.dispatch(pending(A));
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					...snapshotOf(A, []),
					chapters: makeChapterList([one, two], 2),
					headSeq: 20,
					story: { chapterNumber: 2, page: makePage([in2(20)]) },
				}),
			),
		);
		const state = () => store.getState().table;
		const show = (number: number, tableId = A) => store.dispatch(showChapter({ tableId, number }));
		return { store, state, show };
	}

	beforeEach(() => {
		getChapterPageMock.mockReset();
	});

	it("asks for a closed session from its beginning and for the open one from its end", async () => {
		getChapterPageMock.mockResolvedValue(makePage([event(3)]));
		const { state, show } = openOn2();
		await show(1);
		expect(getChapterPageMock).toHaveBeenLastCalledWith(A, 1, { from: "start" });
		expect(state().feed).toMatchObject({ viewedChapter: 1, openedFrom: "start" });
		expect(seqsOf(state())).toEqual([3]);

		getChapterPageMock.mockResolvedValue(makePage([in2(20)]));
		await show(2);
		expect(getChapterPageMock).toHaveBeenLastCalledWith(A, 2, { from: undefined });
		expect(state().feed).toMatchObject({ viewedChapter: 2, openedFrom: "end" });
	});

	it("drops an answer for a session that is no longer on screen", async () => {
		const pages = deferredPages();
		const { state, show } = openOn2();
		const first = show(1);
		void show(2);
		pages[0]!.resolve(makePage([event(3)]));
		await first;
		expect(state().feed).toMatchObject({ viewedChapter: 2, story: null });
	});

	it("only the last request of a session counts: an older answer would hide what came between", async () => {
		const pages = deferredPages();
		const { store, state, show } = openOn2();
		const old = show(2);
		void show(1);
		// Dropped: Sessão 2 is not on screen now. Only a read made after this has it.
		store.dispatch(eventsReceived({ tableId: A, events: [in2(21)] }));
		const last = show(2);
		pages[0]!.resolve(makePage([in2(20)]));
		await old;
		expect(state().feed.story).toBeNull();
		pages[2]!.resolve(makePage([in2(20), in2(21)]));
		await last;
		expect(seqsOf(state())).toEqual([20, 21]);
	});

	it("a failure is told, the session stays chosen, and asking again clears it", async () => {
		getChapterPageMock.mockRejectedValueOnce(new ApiError("network"));
		const { state, show } = openOn2();
		await show(1);
		expect(state()).toMatchObject({ feedError: "story", status: "ready", storyRequest: null });
		expect(state().feed.viewedChapter).toBe(1);

		const pages = deferredPages();
		const again = show(1);
		expect(state().feedError).toBeNull();
		pages[0]!.resolve(makePage([event(3)]));
		await again;
		expect(seqsOf(state())).toEqual([3]);
	});

	it("an old failure changes nothing for the session chosen after it", async () => {
		const pages = deferredPages();
		const { state, show } = openOn2();
		const first = show(1);
		void show(2);
		pages[0]!.reject(new ApiError("network"));
		await first;
		expect(state().feedError).toBeNull();
	});

	it("asks nothing for another table or for a session that does not exist", async () => {
		const { state, show } = openOn2();
		const before = state();
		await show(1, B);
		await show(7);
		expect(getChapterPageMock).not.toHaveBeenCalled();
		expect(state()).toBe(before);
	});

	it("opening the table again lands on the current session, not on the one being reread", async () => {
		getChapterPageMock.mockResolvedValue(makePage([event(3)]));
		const { store, state, show } = openOn2();
		await show(1);
		store.dispatch(pending(A));
		expect(state().feed.viewedChapter).toBeNull();
		store.dispatch(
			snapshotLoaded({
				...snapshotOf(A, []),
				chapters: makeChapterList([one, two], 2),
				story: { chapterNumber: 2, page: makePage([in2(20)]) },
			}),
		);
		expect(state().feed.viewedChapter).toBe(2);
		expect(seqsOf(state())).toEqual([20]);
	});
});

describe("loadPage thunk (Phase 2 D-13, UI-SPEC Paginação)", () => {
	const one = makeChapter({ number: 1, closedAt: 5 });
	const two = makeChapter({ number: 2, openedAt: 5 });
	const in2 = (seq: number) => ({ ...event(seq), chapterNumber: 2 });

	/** Page requests the test answers by hand, in the order they were made. */
	let waiting: { resolve: (page: FeedPage) => void; reject: (error: unknown) => void }[];
	beforeEach(() => {
		waiting = [];
		getChapterPageMock.mockReset();
		getChapterPageMock.mockImplementation(
			() => new Promise((resolve, reject) => waiting.push({ resolve, reject })),
		);
	});

	/** Table A at the end of Sessão 2, a long one, with Sessão 1 closed. */
	function openLong(tableId = A) {
		const store = makeStore();
		store.dispatch(pending(tableId));
		store.dispatch(snapshotLoaded(longSnapshot(tableId, [60, 61])));
		return { store, state: () => store.getState().table };
	}
	const longSnapshot = (tableId: string, seqs: number[], headSeq = seqs.at(-1)!) =>
		makeSnapshot({
			...snapshotOf(tableId, []),
			chapters: makeChapterList([one, two], 2),
			headSeq,
			story: { chapterNumber: 2, page: makePage(seqs.map(in2), { hasMoreBefore: true }) },
		});
	const older = (tableId = A, chapterNumber = 2) =>
		loadPage({ tableId, channel: "story", chapterNumber, direction: "older" });

	it("asks for what is before the window, one request at a time, and puts it there", async () => {
		const { store, state } = openLong();
		const first = store.dispatch(older());
		void store.dispatch(older());
		expect(getChapterPageMock).toHaveBeenCalledExactlyOnceWith(A, 2, { before: 60 });
		expect(state().paging.story.older).toBe("loading");

		waiting[0]!.resolve(makePage([in2(20), in2(21)], { hasMoreBefore: true, hasMoreAfter: true }));
		await first;
		expect(seqsOf(state())).toEqual([20, 21, 60, 61]);
		expect(state().paging.story.older).toBe("idle");
		expect(state().feed.syncedThrough).toBe(61);

		void store.dispatch(older());
		expect(getChapterPageMock).toHaveBeenLastCalledWith(A, 2, { before: 20 });
	});

	it("asks nothing when the window starts at the beginning, or for what is not on screen", async () => {
		const { store, state } = openLong();
		const before = state();
		await store.dispatch(older(B));
		await store.dispatch(older(A, 1));
		expect(state()).toBe(before);
		const last = store.dispatch(older());
		waiting[0]!.resolve(makePage([in2(20)], { hasMoreAfter: true }));
		await last;
		await store.dispatch(older());
		expect(getChapterPageMock).toHaveBeenCalledTimes(1);
	});

	it("a failure keeps what was loaded and is cleared by asking again", async () => {
		const { store, state } = openLong();
		const first = store.dispatch(older());
		waiting[0]!.reject(new ApiError("network"));
		await first;
		expect(state().paging.story.older).toBe("failed");
		expect(seqsOf(state())).toEqual([60, 61]);
		expect(state()).toMatchObject({ status: "ready", feedError: null });
		const again = store.dispatch(older());
		expect(state().paging.story.older).toBe("loading");
		waiting[1]!.resolve(makePage([in2(20)], { hasMoreAfter: true }));
		await again;
		expect(seqsOf(state())).toEqual([20, 60, 61]);
	});

	it("drops the answer, or the failure, for a session the person left, even if they came back", async () => {
		const { store, state } = openLong();
		const old = store.dispatch(older());
		void store.dispatch(showChapter({ tableId: A, number: 1 }));
		expect(state().paging.story.older).toBe("idle");
		const back = store.dispatch(showChapter({ tableId: A, number: 2 }));
		waiting[2]!.resolve(makePage([in2(60), in2(61)], { hasMoreBefore: true }));
		await back;
		const current = store.dispatch(older());
		waiting[0]!.reject(new ApiError("network"));
		await old;
		expect(state().paging.story.older).toBe("loading");
		waiting[3]!.resolve(makePage([in2(20)], { hasMoreAfter: true }));
		await current;
		expect(seqsOf(state())).toEqual([20, 60, 61]);
	});

	it("drops the answer for a table the person left", async () => {
		const { store, state } = openLong();
		const old = store.dispatch(older());
		store.dispatch(pending(B));
		store.dispatch(snapshotLoaded(longSnapshot(B, [60, 61])));
		waiting[0]!.resolve(makePage([in2(20)], { hasMoreAfter: true }));
		await old;
		expect(seqsOf(state())).toEqual([60, 61]);
		expect(state().paging.story.older).toBe("idle");
	});

	it("drops the answer when a new window took the old one's place: it would hide a gap", async () => {
		const { store, state } = openLong();
		const old = store.dispatch(older());
		store.dispatch(feedReloadStarted({ tableId: A }));
		store.dispatch(snapshotLoaded(longSnapshot(A, [2000, 2001])));
		expect(state().paging.story.older).toBe("idle");
		waiting[0]!.resolve(makePage([in2(20), in2(21)], { hasMoreBefore: true, hasMoreAfter: true }));
		await old;
		expect(seqsOf(state())).toEqual([2000, 2001]);
		expect(state().feed.story?.hasMoreBefore).toBe(true);
	});

	it("drops a page read before a reload, even when the window starts at the same message: its texts may have changed (FEED-05)", async () => {
		const { store, state } = openLong();
		const old = store.dispatch(older());
		store.dispatch(feedReloadStarted({ tableId: A }));
		store.dispatch(snapshotLoaded(longSnapshot(A, [60, 61], 2000)));
		expect(state().paging.story.older).toBe("idle");
		waiting[0]!.resolve(makePage([in2(20)], { hasMoreAfter: true }));
		await old;
		expect(seqsOf(state())).toEqual([60, 61]);

		const again = store.dispatch(older());
		const edit = { ...in2(1500), type: "message.edited" as const, targetSeq: 20 };
		waiting[1]!.resolve(makePage([in2(20), edit], { hasMoreAfter: true }));
		await again;
		expect(seqsOf(state())).toEqual([20, 60, 61, 1500]);
	});

	it("live messages that arrive meanwhile change nothing about the request", async () => {
		const { store, state } = openLong();
		const first = store.dispatch(older());
		store.dispatch(eventsReceived({ tableId: A, events: [in2(62)] }));
		expect(state().paging.story.older).toBe("loading");
		waiting[0]!.resolve(makePage([in2(20)], { hasMoreAfter: true }));
		await first;
		expect(seqsOf(state())).toEqual([20, 60, 61, 62]);
	});

	describe("the pages after a session read from its beginning", () => {
		const newer = () =>
			loadPage({ tableId: A, channel: "story", chapterNumber: 1, direction: "newer" });

		async function readOne() {
			const { store, state } = openLong();
			const shown = store.dispatch(showChapter({ tableId: A, number: 1 }));
			waiting[0]!.resolve(makePage([event(2), event(3)], { hasMoreAfter: true }));
			await shown;
			return { store, state };
		}

		it("asks after the window, one request at a time, and puts the page there", async () => {
			const { store, state } = await readOne();
			const first = store.dispatch(newer());
			void store.dispatch(newer());
			expect(getChapterPageMock).toHaveBeenCalledTimes(2);
			expect(getChapterPageMock).toHaveBeenLastCalledWith(A, 1, { after: 3 });
			expect(state().paging.story).toEqual({ older: "idle", newer: "loading" });
			waiting[1]!.resolve(makePage([event(4)], { hasMoreBefore: true }));
			await first;
			expect(seqsOf(state())).toEqual([2, 3, 4]);
			expect(state().paging.story.newer).toBe("idle");
			await store.dispatch(newer());
			expect(getChapterPageMock).toHaveBeenCalledTimes(2);
		});

		it("a failure is of that side only", async () => {
			const { store, state } = await readOne();
			const first = store.dispatch(newer());
			waiting[1]!.reject(new ApiError("network"));
			await first;
			expect(state().paging.story).toEqual({ older: "idle", newer: "failed" });
			expect(seqsOf(state())).toEqual([2, 3]);
		});

		it("drops the answer for a session the person left", async () => {
			const { store, state } = await readOne();
			const first = store.dispatch(newer());
			void store.dispatch(showChapter({ tableId: A, number: 2 }));
			expect(state().paging.story.newer).toBe("idle");
			waiting[1]!.resolve(makePage([event(4)]));
			await first;
			expect(state().feed.story).toBeNull();
		});
	});

	it("the Conversa has its own pages, whatever session is on screen", async () => {
		getConversationPageMock.mockReset();
		const outside = (seq: number) => makeEvent({ ...event(seq), type: "ooc", chapterNumber: null });
		const store = makeStore();
		store.dispatch(
			snapshotLoaded({
				...longSnapshot(A, [60, 61]),
				conversation: makePage([outside(50)], { hasMoreBefore: true }),
			}),
		);
		const state = () => store.getState().table;
		const olderConversation = () =>
			loadPage({
				tableId: A,
				channel: "conversation",
				chapterNumber: null,
				direction: "older",
			});
		getConversationPageMock.mockRejectedValueOnce(new ApiError("network"));
		await store.dispatch(olderConversation());
		expect(getConversationPageMock).toHaveBeenLastCalledWith(A, 50);
		expect(state().paging).toEqual({
			story: { older: "idle", newer: "idle" },
			conversation: { older: "failed" },
		});

		getConversationPageMock.mockResolvedValueOnce(makePage([outside(1)], { hasMoreAfter: true }));
		const again = store.dispatch(olderConversation());
		// Changing session in the meantime has nothing to do with it.
		void store.dispatch(showChapter({ tableId: A, number: 1 }));
		await again;
		expect(state().feed.conversation?.events.map((e) => e.seq)).toEqual([1, 50]);
		expect(state().paging.conversation.older).toBe("idle");
		expect(getChapterPageMock).toHaveBeenCalledTimes(1);

		// A page asked for a window of the Conversa that a reload replaced is dropped too.
		const window = (seq: number) => makePage([outside(seq)], { hasMoreBefore: true });
		store.dispatch(feedReloadStarted({ tableId: A }));
		store.dispatch(snapshotLoaded({ ...longSnapshot(A, [60, 61]), conversation: window(59) }));
		let resolve: (page: FeedPage) => void = () => {};
		getConversationPageMock.mockReturnValueOnce(new Promise((done) => (resolve = done)));
		const late = store.dispatch(olderConversation());
		store.dispatch(feedReloadStarted({ tableId: A }));
		store.dispatch(snapshotLoaded({ ...longSnapshot(A, [2000]), conversation: window(1999) }));
		expect(state().paging.conversation.older).toBe("idle");
		resolve(makePage([outside(1)], { hasMoreAfter: true }));
		await late;
		expect(state().feed.conversation?.events.map((e) => e.seq)).toEqual([1999]);
	});
});

describe("loadStoryEnd thunk (UI-SPEC Botão flutuante da lista, Fim não carregado)", () => {
	const one = makeChapter({ number: 1, closedAt: 50 });
	const two = makeChapter({ number: 2, openedAt: 50 });
	const edit = (seq: number, targetSeq: number) => ({
		...event(seq),
		type: "message.edited" as const,
		targetSeq,
	});
	const lastPage = (...events: TableEvent[]) => makePage(events, { hasMoreBefore: true });

	let waiting: { resolve: (page: FeedPage) => void; reject: (error: unknown) => void }[];
	beforeEach(() => {
		waiting = [];
		getChapterPageMock.mockReset();
		getChapterPageMock.mockImplementation(
			() => new Promise((resolve, reject) => waiting.push({ resolve, reject })),
		);
	});

	/** Table A with Sessão 1, closed and long, read from its beginning: 2 and 3. */
	async function readOne(chapters = [one, two]) {
		waiting = [];
		const store = makeStore();
		store.dispatch(pending(A));
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					...snapshotOf(A, []),
					chapters: makeChapterList(chapters, 2),
					headSeq: 100,
					story: {
						chapterNumber: 2,
						page: makePage([{ ...event(60), chapterNumber: 2 }], { hasMoreBefore: true }),
					},
				}),
			),
		);
		const shown = store.dispatch(showChapter({ tableId: A, number: 1 }));
		waiting[0]!.resolve(makePage([event(2), event(3)], { hasMoreAfter: true }));
		await shown;
		waiting = [];
		getChapterPageMock.mockClear();
		return { store, state: () => store.getState().table };
	}
	const toEnd = (number = 1, tableId = A) => loadStoryEnd({ tableId, number });

	it("asks once for the last page alone, which takes the window's place", async () => {
		const { store, state } = await readOne();
		const openings = state().feedOpening;
		const first = store.dispatch(toEnd());
		void store.dispatch(toEnd());
		expect(getChapterPageMock).toHaveBeenCalledExactlyOnceWith(A, 1);
		expect(state().storyEnd.status).toBe("loading");
		expect(seqsOf(state())).toEqual([2, 3]);
		expect(state().storyOpening).toBe(0);

		waiting[0]!.resolve(lastPage(event(40), event(41)));
		await first;
		expect(seqsOf(state())).toEqual([40, 41]);
		expect(state().storyEnd).toEqual({ status: "idle", request: null });
		// Only the story opened again: the Conversa counts by feedOpening.
		expect(state().storyOpening).toBe(1);
		expect(state().feedOpening).toBe(openings);

		void store.dispatch(
			loadPage({ tableId: A, channel: "story", chapterNumber: 1, direction: "older" }),
		);
		expect(getChapterPageMock).toHaveBeenLastCalledWith(A, 1, { before: 40 });
	});

	it("an edit and a message that arrive meanwhile are not lost", async () => {
		const { store, state } = await readOne([makeChapter({ number: 1 })]);
		const asked = store.dispatch(toEnd());
		store.dispatch(eventsReceived({ tableId: A, events: [edit(101, 3), event(102)] }));
		waiting[0]!.resolve(lastPage(event(3), event(4)));
		await asked;
		expect(seqsOf(state())).toEqual([3, 4, 101, 102]);
	});

	it.each(["network", "rate_limited"] as const)(
		"a failure (%s) keeps what is on screen, and asking again tries again",
		async (code) => {
			const { store, state } = await readOne();
			const asked = store.dispatch(toEnd());
			waiting[0]!.reject(new ApiError(code));
			await asked;
			expect(state().storyEnd).toEqual({ status: "failed", request: null });
			expect(state()).toMatchObject({ status: "ready", feedError: null, storyOpening: 0 });
			expect(seqsOf(state())).toEqual([2, 3]);
			const again = store.dispatch(toEnd());
			expect(state().storyEnd.status).toBe("loading");
			waiting[1]!.resolve(lastPage(event(41)));
			await again;
			expect(seqsOf(state())).toEqual([41]);
		},
	);

	it.each(["answer", "failure"])("cancelled: a late %s changes nothing", async (late) => {
		const { store, state } = await readOne();
		const asked = store.dispatch(toEnd());
		store.dispatch(storyEndCancelled());
		const before = state();
		expect(before.storyEnd).toEqual({ status: "idle", request: null });
		if (late === "answer") waiting[0]!.resolve(lastPage(event(41)));
		else waiting[0]!.reject(new ApiError("network"));
		await asked;
		expect(state()).toBe(before);
	});

	it("after a cancel, only the answer of the newer request counts", async () => {
		const { store, state } = await readOne();
		const old = store.dispatch(toEnd());
		store.dispatch(storyEndCancelled());
		const current = store.dispatch(toEnd());
		waiting[0]!.resolve(lastPage(event(41)));
		await old;
		expect(seqsOf(state())).toEqual([2, 3]);
		expect(state().storyEnd.status).toBe("loading");
		waiting[1]!.resolve(lastPage(event(42)));
		await current;
		expect(seqsOf(state())).toEqual([42]);
	});

	it("another session chosen meanwhile: the answer changes nothing, even after coming back", async () => {
		const { store, state } = await readOne();
		const asked = store.dispatch(toEnd());
		void store.dispatch(showChapter({ tableId: A, number: 2 }));
		expect(state().storyEnd.status).toBe("idle");
		const back = store.dispatch(showChapter({ tableId: A, number: 1 }));
		waiting[2]!.resolve(makePage([event(2)], { hasMoreAfter: true }));
		await back;
		waiting[0]!.resolve(lastPage(event(41)));
		await asked;
		expect(state().feed).toMatchObject({ viewedChapter: 1, openedFrom: "start" });
		expect(seqsOf(state())).toEqual([2]);
	});

	it("another table, or the same one read again: the answer changes nothing", async () => {
		const { store, state } = await readOne();
		const asked = store.dispatch(toEnd());
		store.dispatch(pending(B));
		store.dispatch(snapshotLoaded(snapshotOf(B, [5])));
		waiting[0]!.resolve(lastPage(event(41)));
		await asked;
		expect(seqsOf(state())).toEqual([5]);

		const other = await readOne();
		const late = other.store.dispatch(toEnd());
		other.store.dispatch(feedReloadStarted({ tableId: A }));
		other.store.dispatch(
			snapshotLoaded({
				...snapshotOf(A, []),
				chapters: makeChapterList([makeChapter({ number: 1 })], 1),
				headSeq: 2000,
				story: { chapterNumber: 1, page: lastPage(event(2000)) },
			}),
		);
		expect(other.state().storyEnd.status).toBe("idle");
		waiting[0]!.resolve(lastPage(event(41)));
		await late;
		expect(seqsOf(other.state())).toEqual([2000]);
	});

	it("asks nothing when the end is on screen, or for another session or table", async () => {
		const { store, state } = await readOne();
		const before = state();
		await store.dispatch(toEnd(2));
		await store.dispatch(toEnd(1, B));
		expect(state()).toBe(before);
		const asked = store.dispatch(toEnd());
		waiting[0]!.resolve(lastPage(event(41)));
		await asked;
		await store.dispatch(toEnd());
		expect(getChapterPageMock).toHaveBeenCalledTimes(1);
	});

	it("a failure is forgotten once the window gets to the end by itself", async () => {
		const { store, state } = await readOne();
		const asked = store.dispatch(toEnd());
		waiting[0]!.reject(new ApiError("network"));
		await asked;
		const scrolled = store.dispatch(
			loadPage({ tableId: A, channel: "story", chapterNumber: 1, direction: "newer" }),
		);
		waiting[1]!.resolve(makePage([event(4)], { hasMoreBefore: true }));
		await scrolled;
		expect(state().storyEnd.status).toBe("idle");
	});

	it("opening the table again still lands on the current session (Phase 2 D-13)", async () => {
		const { store, state } = await readOne();
		const asked = store.dispatch(toEnd());
		waiting[0]!.resolve(lastPage(event(41)));
		await asked;
		store.dispatch(pending(A));
		expect(state().feed.viewedChapter).toBeNull();
	});
});
