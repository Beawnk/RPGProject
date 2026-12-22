import {
	PING_INTERVAL_MS,
	PONG_TIMEOUT_MS,
	type Snapshot,
	type TableEvent,
	WS_CONNECT_TIMEOUT_MS,
} from "@rpg/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getSnapshot } from "@/services/api";
import { store } from "@/store/store";
import { openTable } from "@/store/tableSlice";
import { connectTable, reconnectNow } from "./socket";
import {
	makeChapter,
	makeChapterList,
	makeEvent,
	makePage,
	makeSeat,
	makeSeatList,
	makeSnapshot,
} from "@/test/fixtures";

/** Stands in for partysocket: records listeners so a test can fire open/message/close by hand. */
const fake = vi.hoisted(() => {
	class FakeSocket {
		static instances: FakeSocket[] = [];
		readonly OPEN = 1;
		readyState = 0;
		closed = false;
		reconnects = 0;
		sent: unknown[] = [];
		readonly options: unknown;
		private listeners = new Map<string, ((event: unknown) => void)[]>();

		constructor(_url?: unknown, _protocols?: unknown, options?: unknown) {
			this.options = options;
			FakeSocket.instances.push(this);
		}

		addEventListener(type: string, listener: (event: unknown) => void) {
			this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
		}

		emit(type: string, event: unknown = {}) {
			if (type === "open") this.readyState = this.OPEN;
			for (const listener of this.listeners.get(type) ?? []) listener(event);
		}

		send(data: unknown) {
			this.sent.push(data);
		}

		reconnect() {
			this.reconnects += 1;
		}

		close() {
			this.closed = true;
		}
	}
	return { FakeSocket };
});

vi.mock("partysocket/ws", () => ({ default: fake.FakeSocket }));

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, getSnapshot: vi.fn(), wsTicket: vi.fn(async () => "ticket") };
});

const getSnapshotMock = vi.mocked(getSnapshot);

const A = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const B = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

function event(seq: number, seatId: string): TableEvent {
	return makeEvent({ seq, seatId, body: `#${seq}`, createdAt: seq });
}

function snapshotOf(tableId: string, seqs: number[]): Snapshot {
	const seatId = `gm-${tableId.slice(0, 4)}`;
	return makeSnapshot({
		table: { id: tableId, name: `Mesa ${tableId.slice(0, 4)}`, createdAt: 1 },
		mySeatId: seatId,
		seats: makeSeatList([makeSeat({ id: seatId })]),
		events: seqs.map((seq) => event(seq, seatId)),
	});
}

/** A snapshot request the test answers later, in the order it chooses. */
function deferredSnapshots() {
	const waiting: { tableId: string; resolve: (snapshot: Snapshot) => void }[] = [];
	getSnapshotMock.mockImplementation(
		(tableId) => new Promise<Snapshot>((resolve) => waiting.push({ tableId, resolve })),
	);
	return {
		answerAll(tableId: string, snapshot: Snapshot) {
			for (const request of waiting.filter((r) => r.tableId === tableId)) {
				request.resolve(snapshot);
			}
		},
	};
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const lastSocket = () => fake.FakeSocket.instances.at(-1)!;
const seqs = () => store.getState().table.feed.story?.events.map((e) => e.seq);

let stops: (() => void)[] = [];

beforeEach(() => {
	getSnapshotMock.mockReset();
	fake.FakeSocket.instances = [];
	// The app store is shared by every test here: opening another table drops what the last left.
	store.dispatch(openTable.pending("reset", crypto.randomUUID()));
});

afterEach(() => {
	for (const stop of stops) stop();
	stops = [];
});

describe("connectTable and the table state", () => {
	it("hands a `chapters` push to the slice as its own case, never as presence (FEED-06)", async () => {
		const snapshots = deferredSnapshots();
		const opening = store.dispatch(openTable(A));
		stops.push(connectTable(A));
		lastSocket().emit("open");
		snapshots.answerAll(A, snapshotOf(A, [1]));
		await opening;
		await flush();

		const chapters = makeChapterList(
			[makeChapter({ number: 1, closedAt: 5 }), makeChapter({ number: 2 })],
			7,
		);
		lastSocket().emit("message", { data: JSON.stringify({ v: 2, type: "chapters", chapters }) });
		await flush();

		const table = store.getState().table;
		expect(table.feed.chapters).toEqual(chapters.items);
		expect(table.feed.chaptersRevision).toBe(7);
		expect(table.online).toEqual([]);
	});

	it("keeps events pushed before the first snapshot of the table (CR-52)", async () => {
		const snapshots = deferredSnapshots();
		const opening = store.dispatch(openTable(A));
		stops.push(connectTable(A));
		lastSocket().emit("open");
		lastSocket().emit("message", {
			data: JSON.stringify({ v: 2, type: "events", events: [event(5, "gm-6f1c")] }),
		});

		snapshots.answerAll(A, snapshotOf(A, [1, 2, 3, 4]));
		await opening;
		await flush();

		expect(store.getState().table.table?.id).toBe(A);
		expect(seqs()).toEqual([1, 2, 3, 4, 5]);
	});

	it("never shows a late snapshot or push of a table the person left (CR-51)", async () => {
		const snapshots = deferredSnapshots();
		const openingA = store.dispatch(openTable(A));
		const stopA = connectTable(A);
		const socketA = lastSocket();
		socketA.emit("open");
		stopA();

		const openingB = store.dispatch(openTable(B));
		stops.push(connectTable(B));
		lastSocket().emit("open");
		snapshots.answerAll(B, snapshotOf(B, [1, 2]));
		await openingB;

		snapshots.answerAll(A, snapshotOf(A, [1, 2, 3]));
		await openingA;
		socketA.emit("message", {
			data: JSON.stringify({ v: 2, type: "events", events: [event(9, "gm-6f1c")] }),
		});
		await flush();

		const table = store.getState().table;
		expect(table.table?.id).toBe(B);
		expect(table.feed.story?.events.every((e) => e.seatId === "gm-0a1b")).toBe(true);
		expect(seqs()).toEqual([1, 2]);
	});
});

describe("the story of the session on screen is missing (Phase 2 D-13)", () => {
	const push = (message: object) =>
		lastSocket().emit("message", { data: JSON.stringify({ v: 2, ...message }) });
	/** Sessão 1 is current again: the client knew it, so its messages have to be read. */
	const reopened = (revision: number, title: string | null = null) =>
		makeChapterList(
			[
				makeChapter({ number: 1, title }),
				makeChapter({ number: 2, openedAt: 5, closedAt: revision }),
			],
			revision,
		);
	const onSession2 = (): Snapshot =>
		makeSnapshot({
			...snapshotOf(A, []),
			chapters: makeChapterList(
				[makeChapter({ number: 1, closedAt: 5 }), makeChapter({ number: 2, openedAt: 5 })],
				2,
			),
			headSeq: 10,
			story: { chapterNumber: 2, page: makePage() },
		});

	/** Opens table A on Sessão 2, then forgets the reads that took. */
	async function openOnSession2() {
		getSnapshotMock.mockResolvedValue(onSession2());
		await store.dispatch(openTable(A));
		stops.push(connectTable(A));
		lastSocket().emit("open");
		await flush();
		getSnapshotMock.mockReset();
	}

	it("reads the snapshot once and fills the window, whatever is pushed meanwhile", async () => {
		await openOnSession2();
		const snapshots = deferredSnapshots();
		push({ type: "chapters", chapters: reopened(3) });
		push({ type: "chapters", chapters: reopened(4, "O porão") });
		push({ type: "events", events: [event(12, "gm-6f1c")] });
		expect(getSnapshotMock).toHaveBeenCalledTimes(1);
		expect(store.getState().table.feed.story).toBeNull();

		snapshots.answerAll(A, {
			...snapshotOf(A, [3, 4, 11]),
			chapters: reopened(4, "O porão"),
		});
		await flush();
		expect(seqs()).toEqual([3, 4, 11, 12]);
		expect(getSnapshotMock).toHaveBeenCalledTimes(1);
	});

	it("does not loop on a failed read: the next push tries again", async () => {
		await openOnSession2();
		getSnapshotMock.mockRejectedValue(new Error("offline"));
		push({ type: "chapters", chapters: reopened(3) });
		await flush();
		await flush();
		expect(getSnapshotMock).toHaveBeenCalledTimes(1);

		push({ type: "chapters", chapters: reopened(4) });
		expect(getSnapshotMock).toHaveBeenCalledTimes(2);
		await flush();
	});

	it("reads nothing for a session new to the client: it starts empty and complete", async () => {
		await openOnSession2();
		push({
			type: "chapters",
			chapters: makeChapterList([makeChapter({ number: 3, openedAt: 9 })], 5),
		});
		expect(getSnapshotMock).not.toHaveBeenCalled();
		expect(store.getState().table.feed.story?.events).toEqual([]);
	});
});

describe("reconnectNow (WR-51)", () => {
	it("swaps in a fresh socket right away instead of waiting for the backoff", () => {
		getSnapshotMock.mockImplementation(() => new Promise<Snapshot>(() => {}));
		stops.push(connectTable(A));
		const first = lastSocket();
		first.emit("open");
		first.emit("close");
		expect(store.getState().connection.status).toBe("reconnecting");

		reconnectNow();

		expect(fake.FakeSocket.instances).toHaveLength(2);
		expect(first.closed).toBe(true);
		expect(first.reconnects).toBe(0);
		const second = lastSocket();
		second.emit("open");
		expect(store.getState().connection.status).toBe("open");

		// The replaced socket no longer talks to the store.
		first.emit("close");
		expect(store.getState().connection.status).toBe("open");
	});

	it("does nothing once the table was left", () => {
		const stop = connectTable(A);
		stop();
		reconnectNow();
		expect(fake.FakeSocket.instances).toHaveLength(1);
	});
});

describe("heartbeat and connection options", () => {
	beforeEach(() => {
		getSnapshotMock.mockImplementation(() => new Promise<Snapshot>(() => {}));
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("builds every socket with a 10 s connection timeout and no queue", () => {
		stops.push(connectTable(A));
		expect(lastSocket().options).toMatchObject({
			connectionTimeout: WS_CONNECT_TIMEOUT_MS,
			maxEnqueuedMessages: 0,
		});
	});

	it("tolerates one ping without a pong and reconnects after two in a row", () => {
		stops.push(connectTable(A));
		const socket = lastSocket();
		socket.emit("open");

		vi.advanceTimersByTime(PING_INTERVAL_MS);
		expect(socket.sent).toEqual(["ping"]);
		vi.advanceTimersByTime(PONG_TIMEOUT_MS);
		expect(socket.reconnects).toBe(0);
		expect(store.getState().connection.status).toBe("open");

		vi.advanceTimersByTime(PING_INTERVAL_MS - PONG_TIMEOUT_MS);
		expect(socket.sent).toEqual(["ping", "ping"]);
		vi.advanceTimersByTime(PONG_TIMEOUT_MS);
		expect(socket.reconnects).toBe(1);
	});

	it("starts the count over when a late pong arrives", () => {
		stops.push(connectTable(A));
		const socket = lastSocket();
		socket.emit("open");

		vi.advanceTimersByTime(PING_INTERVAL_MS + PONG_TIMEOUT_MS);
		socket.emit("message", { data: "pong" });
		vi.advanceTimersByTime(PING_INTERVAL_MS - PONG_TIMEOUT_MS);
		expect(socket.sent).toEqual(["ping", "ping"]);
		vi.advanceTimersByTime(PONG_TIMEOUT_MS);
		expect(socket.reconnects).toBe(0);
	});
});
