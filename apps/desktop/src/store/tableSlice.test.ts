import type { ChapterList, Seat, Snapshot, TableEvent } from "@rpg/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSnapshot } from "@/services/api";
import { getLastTableId } from "@/services/prefs";
import { makeStore } from "./store";
import {
	catchUpApplied,
	chaptersUpdated,
	eventsReceived,
	feedReloadStarted,
	openTable,
	presenceChanged,
	seatsUpdated,
	snapshotLoaded,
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
	makeSeat,
	makeSeatList,
	makeSnapshot,
} from "@/test/fixtures";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, getSnapshot: vi.fn() };
});

const getSnapshotMock = vi.mocked(getSnapshot);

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

	it("keeps the names of a revision 3 push when a snapshot with revision 2 arrives after it", () => {
		const state = reduce(
			pending(A),
			seatsUpdated({ tableId: A, seats: makeSeatList(named("Bea Mestra"), 3) }),
			snapshotLoaded({ ...snapshotOf(A, [1]), seats: makeSeatList(named("Bea"), 2) }),
		);
		expect(state.seats.map((seat) => seat.displayName)).toEqual(["Bea Mestra"]);
		expect(state.seatsRevision).toBe(3);
	});

	it("leaves feed, seats and mySeatId as they were for a late snapshot (headSeq below the cursor)", () => {
		const before = reduce(pending(A), snapshotLoaded(snapshotOf(A, [1, 2, 3])));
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
