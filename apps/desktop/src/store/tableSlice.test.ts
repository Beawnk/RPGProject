import type { ChapterList, Seat, Snapshot, TableEvent } from "@rpg/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSnapshot } from "@/services/api";
import { getLastTableId } from "@/services/prefs";
import { makeStore } from "./store";
import {
	eventsReceived,
	openTable,
	presenceChanged,
	seatsUpdated,
	snapshotLoaded,
	chaptersUpdated,
	tableReducer,
	type TableState,
} from "./tableSlice";
import { makeChapter, makeChapterList, makeEvent, makeSnapshot } from "@/test/fixtures";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, getSnapshot: vi.fn() };
});

const getSnapshotMock = vi.mocked(getSnapshot);

const A = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const B = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

const seatA: Seat = { id: "gm-a", role: "gm", kind: "human", displayName: "Bea", joinedAt: 1 };
const seatB: Seat = { id: "gm-b", role: "gm", kind: "human", displayName: "Ana", joinedAt: 1 };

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
		seats: [seat],
		events: seqs.map((seq) => event(seq, seat.id)),
		chapters,
	});
}

const pending = (tableId: string) => openTable.pending("request", tableId);
const seqsOf = (state: TableState) => state.events.map((e) => e.seq);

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
		expect(state.events.every((e) => e.seatId === "gm-b")).toBe(true);
	});

	it("drops events, seats and presence pushed for another table", () => {
		const state = reduce(
			pending(B),
			snapshotLoaded(snapshotOf(B, [1], seatB)),
			eventsReceived({ tableId: A, events: [event(1), event(2)] }),
			seatsUpdated({ tableId: A, seats: [seatA] }),
			presenceChanged({ tableId: A, online: ["gm-a"] }),
		);
		expect(state.events).toEqual([event(1, "gm-b")]);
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
		expect(state.chapters).toEqual([open1]);
		expect(state.chaptersRevision).toBe(1);
	});

	it("keeps a revision 2 push when a snapshot with revision 1 arrives after it", () => {
		const state = reduce(
			pending(A),
			chaptersUpdated({ tableId: A, chapters: makeChapterList([closed1, open2], 2) }),
			snapshotLoaded(snapshotOf(A, [1], seatA, makeChapterList([open1], 1))),
		);
		expect(state.chapters).toEqual([closed1, open2]);
		expect(state.chaptersRevision).toBe(2);
	});

	it("changes nothing for an equal revision", () => {
		const state = reduce(
			pending(A),
			chaptersUpdated({ tableId: A, chapters: makeChapterList([open1], 1) }),
			chaptersUpdated({ tableId: A, chapters: makeChapterList([closed1], 1) }),
		);
		expect(state.chapters).toEqual([open1]);
	});

	it("takes a higher revision and drops a list of another table", () => {
		const state = reduce(
			pending(A),
			chaptersUpdated({ tableId: A, chapters: makeChapterList([open1], 1) }),
			chaptersUpdated({ tableId: B, chapters: makeChapterList([closed1, open2], 9) }),
			chaptersUpdated({ tableId: A, chapters: makeChapterList([closed1, open2], 2) }),
		);
		expect(state.chapters).toEqual([closed1, open2]);
		expect(state.chaptersRevision).toBe(2);
	});

	it("starts empty with no revision for a new table", () => {
		const state = reduce(
			pending(A),
			chaptersUpdated({ tableId: A, chapters: makeChapterList([open1], 3) }),
			pending(B),
		);
		expect(state.chapters).toEqual([]);
		expect(state.chaptersRevision).toBeNull();
	});
});
