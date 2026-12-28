import {
	CATCH_UP_RETRY_MS,
	PING_INTERVAL_MS,
	PONG_TIMEOUT_MS,
	PROTOCOL_VERSION,
	SEAT_MOVED_CLOSE,
	type CatchUpPage,
	type FeedPage,
	type Snapshot,
	type TableEvent,
	WS_CONNECT_TIMEOUT_MS,
} from "@rpg/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bannerState } from "@/features/connection/banner";
import { ApiError, catchUp, getChapterPage, getSnapshot, wsTicket } from "@/services/api";
import { store } from "@/store/store";
import { openTable } from "@/store/tableSlice";
import { connectTable, reconnectNow } from "./socket";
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

/** Stands in for partysocket: records listeners so a test can fire open/message/close by hand. */
const fake = vi.hoisted(() => {
	class FakeSocket {
		static instances: FakeSocket[] = [];
		readonly OPEN = 1;
		readyState = 0;
		closed = false;
		reconnects = 0;
		sent: unknown[] = [];
		/** The address of the last attempt. */
		address = "";
		readonly options: { shouldReconnectOnClose?: (event: { code: number }) => boolean };
		private readonly url: unknown;
		private listeners = new Map<string, ((event: unknown) => void)[]>();

		constructor(url?: unknown, _protocols?: unknown, options?: unknown) {
			this.url = url;
			this.options = options as FakeSocket["options"];
			FakeSocket.instances.push(this);
		}

		addEventListener(type: string, listener: (event: unknown) => void) {
			this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
		}

		emit(type: string, event: unknown = {}) {
			if (type === "open") this.readyState = this.OPEN;
			if (type === "close") this.readyState = 3;
			for (const listener of this.listeners.get(type) ?? []) listener(event);
		}

		/** One connection attempt as partysocket makes it: the URL provider, or an "error". */
		async attempt() {
			try {
				this.address = await (this.url as () => Promise<string>)();
			} catch {
				this.emit("error");
			}
		}

		/**
		 * The server closes the socket with this code. As in partysocket, whether there is another
		 * attempt is decided before the listeners run, by the option and by our own close().
		 */
		async closedByServer(code: number) {
			const again = !this.closed && (this.options.shouldReconnectOnClose?.({ code }) ?? true);
			this.emit("close", { code });
			if (again) await this.attempt();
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
	type SocketClass = new (...args: unknown[]) => object;
	/** The class connectTable gets; one test puts the real partysocket here. */
	const using: { current: SocketClass } = { current: FakeSocket };
	return { FakeSocket, using };
});

vi.mock("partysocket/ws", () => ({
	default: function (...args: unknown[]) {
		return new fake.using.current(...args);
	},
}));

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return {
		...actual,
		getSnapshot: vi.fn(),
		getChapterPage: vi.fn(),
		catchUp: vi.fn(),
		wsTicket: vi.fn(async () => "ticket"),
	};
});

const getSnapshotMock = vi.mocked(getSnapshot);
const getChapterPageMock = vi.mocked(getChapterPage);
const catchUpMock = vi.mocked(catchUp);
const wsTicketMock = vi.mocked(wsTicket);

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

/** Catch-up requests the test answers later, by the order they were made. */
function deferredPages() {
	const waiting: ((page: CatchUpPage) => void)[] = [];
	catchUpMock.mockImplementation(
		() => new Promise<CatchUpPage>((resolve) => waiting.push(resolve)),
	);
	return { answer: (index: number, page: CatchUpPage) => waiting[index]!(page) };
}

/** The room has nothing newer than the cursor the client asks with. */
const nothingMissed = () =>
	catchUpMock.mockImplementation(async (_tableId, after) =>
		makeCatchUpPage({ headSeq: after, mySeatId: "gm-6f1c" }),
	);

/** The browser's own socket under the real partysocket; the test plays the server. */
class BrowserSocket extends EventTarget {
	static last: BrowserSocket;
	/** True for a server that refuses every upgrade: "error" and "close", and never "open". */
	static refused = false;
	readyState = 1;
	constructor() {
		super();
		BrowserSocket.last = this;
		if (!BrowserSocket.refused) return;
		this.readyState = 0;
		setTimeout(() => {
			this.dispatchEvent(new Event("error"));
			this.closedByServer(1006);
		}, 0);
	}
	close() {
		this.readyState = 3;
	}
	opened() {
		this.dispatchEvent(new Event("open"));
	}
	closedByServer(code: number) {
		this.readyState = 3;
		this.dispatchEvent(Object.assign(new Event("close"), { code, reason: "" }));
	}
}

/** From here on the connection is the real partysocket over BrowserSocket. */
async function useRealPartysocket() {
	const real = await vi.importActual<{ default: typeof fake.using.current }>("partysocket/ws");
	fake.using.current = real.default;
	BrowserSocket.refused = false;
	vi.stubGlobal("WebSocket", BrowserSocket);
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const lastSocket = () => fake.FakeSocket.instances.at(-1)!;
const seqs = () => store.getState().table.feed.story?.events.map((e) => e.seq);

let stops: (() => void)[] = [];

beforeEach(() => {
	getSnapshotMock.mockReset();
	getChapterPageMock.mockReset();
	catchUpMock.mockReset();
	nothingMissed();
	wsTicketMock.mockReset();
	wsTicketMock.mockResolvedValue("ticket");
	fake.using.current = fake.FakeSocket;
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
		lastSocket().emit("message", {
			data: JSON.stringify({ v: PROTOCOL_VERSION, type: "chapters", chapters }),
		});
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
			data: JSON.stringify({ v: PROTOCOL_VERSION, type: "events", events: [event(5, "gm-6f1c")] }),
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
			data: JSON.stringify({ v: PROTOCOL_VERSION, type: "events", events: [event(9, "gm-6f1c")] }),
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
		lastSocket().emit("message", { data: JSON.stringify({ v: PROTOCOL_VERSION, ...message }) });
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

	it("reads that session once and fills the window, whatever is pushed meanwhile", async () => {
		await openOnSession2();
		let answer: (page: FeedPage) => void = () => {};
		getChapterPageMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		push({ type: "chapters", chapters: reopened(3) });
		push({ type: "chapters", chapters: reopened(4, "O porão") });
		push({ type: "events", events: [event(12, "gm-6f1c")] });
		// Sessão 1 is the open one now: it is read from its end.
		expect(getChapterPageMock.mock.calls).toEqual([[A, 1, { from: undefined }]]);
		expect(store.getState().table.feed.story).toBeNull();

		answer(makePage([3, 4, 11].map((seq) => event(seq, "gm-6f1c"))));
		await flush();
		expect(seqs()).toEqual([3, 4, 11, 12]);
		expect(getChapterPageMock).toHaveBeenCalledTimes(1);
		expect(getSnapshotMock).not.toHaveBeenCalled();
	});

	it("a failed read waits for the person or for the next connection, whatever is pushed", async () => {
		await openOnSession2();
		getChapterPageMock.mockRejectedValueOnce(new ApiError("network"));
		push({ type: "chapters", chapters: reopened(3) });
		await flush();
		expect(store.getState().table.feedError).toBe("story");
		push({ type: "chapters", chapters: reopened(4) });
		await flush();
		expect(getChapterPageMock).toHaveBeenCalledTimes(1);

		getChapterPageMock.mockResolvedValue(makePage([event(3, "gm-6f1c"), event(11, "gm-6f1c")]));
		lastSocket().emit("close");
		lastSocket().emit("open");
		await flush();
		expect(getChapterPageMock).toHaveBeenCalledTimes(2);
		expect(seqs()).toEqual([3, 11]);
		expect(store.getState().table.feedError).toBeNull();
	});

	it("reads nothing for a session new to the client: it starts empty and complete", async () => {
		await openOnSession2();
		push({
			type: "chapters",
			chapters: makeChapterList([makeChapter({ number: 3, openedAt: 9 })], 5),
		});
		expect(getSnapshotMock).not.toHaveBeenCalled();
		expect(getChapterPageMock).not.toHaveBeenCalled();
		expect(store.getState().table.feed.story?.events).toEqual([]);
	});
});

describe("a drop and what was missed (FEED-08, Phase 2 D-27)", () => {
	const push = (events: TableEvent[], socket = lastSocket()) =>
		socket.emit("message", {
			data: JSON.stringify({ v: PROTOCOL_VERSION, type: "events", events }),
		});
	const status = () => store.getState().connection.status;
	const cursor = () => store.getState().table.feed.syncedThrough;
	const pageOf = (events: TableEvent[], overrides: Partial<CatchUpPage> = {}) =>
		makeCatchUpPage({ events, mySeatId: "gm-6f1c", ...overrides });
	const story = (...numbers: number[]) => numbers.map((seq) => event(seq, "gm-6f1c"));

	/** Table A open and in sync up to seq 4. */
	async function openTableA() {
		getSnapshotMock.mockResolvedValue(snapshotOf(A, [1, 2, 3, 4]));
		await store.dispatch(openTable(A));
		stops.push(connectTable(A));
		lastSocket().emit("open");
		await flush();
		getSnapshotMock.mockClear();
		catchUpMock.mockClear();
		return lastSocket();
	}

	it("live frames move the cursor once the sync finished", async () => {
		await openTableA();
		expect(status()).toBe("open");
		push(story(5, 6));
		expect(seqs()).toEqual([1, 2, 3, 4, 5, 6]);
		expect(cursor()).toBe(6);
	});

	it("says it is connected again only after the last page", async () => {
		const socket = await openTableA();
		push(story(5));
		const pages = deferredPages();
		socket.emit("close");
		expect(status()).toBe("reconnecting");
		socket.emit("open");
		await flush();
		expect(catchUpMock).toHaveBeenLastCalledWith(A, 5);

		pages.answer(0, pageOf(story(6), { scannedThrough: 205, headSeq: 207 }));
		await flush();
		expect(catchUpMock).toHaveBeenLastCalledWith(A, 205);
		expect(status()).toBe("reconnecting");

		pages.answer(1, pageOf(story(206, 207)));
		await flush();
		expect(status()).toBe("open");
		expect(seqs()).toEqual([1, 2, 3, 4, 5, 6, 206, 207]);
		expect(getSnapshotMock).not.toHaveBeenCalled();
	});

	it("a frame during the loop shows once and does not move the cursor (Pitfall 2)", async () => {
		const socket = await openTableA();
		const pages = deferredPages();
		socket.emit("close");
		socket.emit("open");
		await flush();
		push(story(7));
		expect(seqs()).toEqual([1, 2, 3, 4, 7]);
		expect(cursor()).toBe(4);

		// Another drop now: the next loop still asks from 4, so 5 and 6 are not skipped.
		socket.emit("close");
		socket.emit("open");
		await flush();
		expect(catchUpMock).toHaveBeenLastCalledWith(A, 4);
		pages.answer(1, pageOf(story(5, 6, 7)));
		await flush();
		expect(seqs()).toEqual([1, 2, 3, 4, 5, 6, 7]);
		expect(cursor()).toBe(7);
	});

	it("the same socket reopened: the first loop's page writes nothing and one loop runs", async () => {
		const socket = await openTableA();
		const pages = deferredPages();
		socket.emit("close");
		socket.emit("open");
		await flush();
		socket.emit("close");
		socket.emit("open");
		await flush();
		expect(fake.FakeSocket.instances).toHaveLength(1);
		expect(catchUpMock).toHaveBeenCalledTimes(2);

		const before = store.getState();
		pages.answer(0, pageOf(story(5), { scannedThrough: 5, headSeq: 300 }));
		await flush();
		expect(store.getState()).toBe(before);
		expect(catchUpMock).toHaveBeenCalledTimes(2);

		pages.answer(1, pageOf(story(5, 6)));
		await flush();
		expect(seqs()).toEqual([1, 2, 3, 4, 5, 6]);
		expect(status()).toBe("open");
		expect(catchUpMock).toHaveBeenCalledTimes(2);
	});

	it("only one retry timer exists after a drop during the wait", async () => {
		const socket = await openTableA();
		vi.useFakeTimers();
		try {
			catchUpMock.mockRejectedValue(new ApiError("network"));
			socket.emit("close");
			socket.emit("open");
			await vi.advanceTimersByTimeAsync(1000);
			socket.emit("close");
			expect(vi.getTimerCount()).toBe(0);
			socket.emit("open");
			await vi.advanceTimersByTimeAsync(0);
			// The heartbeat's interval and one retry.
			expect(vi.getTimerCount()).toBe(2);
			expect(catchUpMock).toHaveBeenCalledTimes(2);

			await vi.advanceTimersByTimeAsync(CATCH_UP_RETRY_MS);
			expect(catchUpMock).toHaveBeenCalledTimes(3);
			expect(status()).toBe("reconnecting");
		} finally {
			for (const stop of stops) stop();
			vi.useRealTimers();
		}
	});

	it("'Tentar agora' stops the loop of the old socket and starts a fresh one", async () => {
		const socket = await openTableA();
		const pages = deferredPages();
		socket.emit("close");
		socket.emit("open");
		await flush();
		reconnectNow();
		const before = store.getState();
		pages.answer(0, pageOf(story(5), { scannedThrough: 5, headSeq: 300 }));
		await flush();
		expect(store.getState()).toBe(before);
		expect(catchUpMock).toHaveBeenCalledTimes(1);

		lastSocket().emit("open");
		await flush();
		expect(catchUpMock).toHaveBeenCalledTimes(2);
		pages.answer(1, pageOf(story(5)));
		await flush();
		expect(status()).toBe("open");
		expect(seqs()).toEqual([1, 2, 3, 4, 5]);
	});

	it("leaving the table stops the loop", async () => {
		const socket = await openTableA();
		const pages = deferredPages();
		socket.emit("close");
		socket.emit("open");
		await flush();
		for (const stop of stops) stop();
		const before = store.getState();
		pages.answer(0, pageOf(story(5)));
		await flush();
		expect(store.getState()).toBe(before);
	});
});

describe("the table refused this device (T-02-05-04)", () => {
	const table = () => store.getState().table;

	async function openTableA() {
		getSnapshotMock.mockResolvedValue(snapshotOf(A, [1, 2]));
		await store.dispatch(openTable(A));
		stops.push(connectTable(A));
	}

	it.each(["not_member", "table_not_found", "seat_moved"] as const)(
		"a ticket refused with %s closes the socket for good and shows the table error",
		async (code) => {
			await openTableA();
			const socket = lastSocket();
			wsTicketMock.mockRejectedValue(new ApiError(code));
			await socket.attempt();

			expect(table()).toMatchObject({ status: "error", loadError: code });
			expect(socket.closed).toBe(true);
			// Our own close and the failed attempt say nothing about the connection.
			socket.emit("close");
			expect(store.getState().connection).toMatchObject({ status: "connecting", lostAt: null });
			reconnectNow();
			expect(fake.FakeSocket.instances).toHaveLength(1);
		},
	);

	it("a refused catch-up page does the same, with no new ticket", async () => {
		await openTableA();
		const socket = lastSocket();
		await socket.attempt();
		socket.emit("open");
		await flush();
		socket.emit("close");
		catchUpMock.mockRejectedValue(new ApiError("not_member"));
		wsTicketMock.mockClear();
		socket.emit("open");
		await flush();

		expect(table()).toMatchObject({ status: "error", loadError: "not_member" });
		expect(socket.closed).toBe(true);
		expect(wsTicketMock).not.toHaveBeenCalled();
		reconnectNow();
		expect(fake.FakeSocket.instances).toHaveLength(1);
	});

	it.each(["network", "internal", "rate_limited", "unauthorized"] as const)(
		"a ticket that failed with %s leaves the retries to partysocket",
		async (code) => {
			await openTableA();
			const socket = lastSocket();
			wsTicketMock.mockRejectedValueOnce(new ApiError(code));
			await socket.attempt();
			expect(socket.closed).toBe(false);
			expect(table().status).toBe("ready");
			expect(store.getState().connection.status).toBe("reconnecting");
		},
	);

	it("a refusal that belongs to a table already left changes nothing", async () => {
		await openTableA();
		const socket = lastSocket();
		wsTicketMock.mockRejectedValue(new ApiError("not_member"));
		const attempt = socket.attempt();
		for (const stop of stops) stop();
		await attempt;
		expect(table().status).toBe("ready");
	});

	it("the real partysocket makes no other attempt after a refusal, and goes on otherwise", async () => {
		const real = await vi.importActual<{ default: typeof fake.using.current }>("partysocket/ws");
		fake.using.current = real.default;
		getSnapshotMock.mockResolvedValue(snapshotOf(A, [1, 2]));
		await store.dispatch(openTable(A));
		vi.useFakeTimers();
		try {
			wsTicketMock.mockRejectedValueOnce(new ApiError("network"));
			wsTicketMock.mockRejectedValueOnce(new ApiError("internal"));
			wsTicketMock.mockRejectedValue(new ApiError("not_member"));
			const stop = connectTable(A);
			await vi.advanceTimersByTimeAsync(120_000);
			expect(wsTicketMock).toHaveBeenCalledTimes(3);
			expect(table()).toMatchObject({ status: "error", loadError: "not_member" });
			stop();
		} finally {
			vi.useRealTimers();
		}
	});
});

describe("the seat went to another device (Phase 2 D-22, T-02-15-01)", () => {
	const table = () => store.getState().table;

	/** Every connection status the store went through since the call. */
	function recordStatus() {
		const seen = new Set<string>();
		stops.push(store.subscribe(() => void seen.add(store.getState().connection.status)));
		return seen;
	}

	/** Table A open and in sync, with the ticket of that opening already forgotten. */
	async function openTableA() {
		getSnapshotMock.mockResolvedValue(snapshotOf(A, [1, 2]));
		await store.dispatch(openTable(A));
		stops.push(connectTable(A));
		const socket = lastSocket();
		await socket.attempt();
		socket.emit("open");
		await flush();
		expect(store.getState().connection.status).toBe("open");
		wsTicketMock.mockClear();
		catchUpMock.mockClear();
		return socket;
	}

	function expectMoved(socket: ReturnType<typeof lastSocket>) {
		expect(table()).toMatchObject({ status: "error", loadError: "seat_moved", seats: [] });
		expect(table().feed.story).toBeNull();
		expect(socket.closed).toBe(true);
		reconnectNow();
		expect(fake.FakeSocket.instances).toHaveLength(1);
	}

	it("the close code alone is enough: no ticket, no read and no lost connection", async () => {
		const socket = await openTableA();
		const status = recordStatus();
		await socket.closedByServer(SEAT_MOVED_CLOSE);
		await flush();

		expectMoved(socket);
		expect(wsTicketMock).not.toHaveBeenCalled();
		expect(catchUpMock).not.toHaveBeenCalled();
		expect([...status]).toEqual(["open"]);
	});

	it("so is the ticket, when the close code was lost on the way: one is asked, and no other", async () => {
		getSnapshotMock.mockResolvedValue(snapshotOf(A, [1, 2]));
		await store.dispatch(openTable(A));
		stops.push(connectTable(A));
		const status = recordStatus();
		wsTicketMock.mockRejectedValue(new ApiError("seat_moved"));
		await lastSocket().attempt();
		await flush();

		expectMoved(lastSocket());
		expect(wsTicketMock).toHaveBeenCalledTimes(1);
		expect([...status]).toEqual(["connecting"]);
	});

	it("so is the catch-up, for a move between the ticket and the read", async () => {
		getSnapshotMock.mockResolvedValue(snapshotOf(A, [1, 2]));
		await store.dispatch(openTable(A));
		stops.push(connectTable(A));
		const status = recordStatus();
		catchUpMock.mockRejectedValue(new ApiError("seat_moved"));
		await lastSocket().attempt();
		lastSocket().emit("open");
		await flush();

		expectMoved(lastSocket());
		expect(wsTicketMock).toHaveBeenCalledTimes(1);
		expect(catchUpMock).toHaveBeenCalledTimes(1);
		expect([...status]).toEqual(["open"]);
	});

	it("any other close code is a drop: 1012 asks for a ticket and reloads as the recovered seat", async () => {
		const socket = await openTableA();
		const recovered = snapshotOf(A, [1, 2, 3]);
		getSnapshotMock.mockResolvedValue({
			...recovered,
			mySeatId: "ana",
			seats: makeSeatList(
				[makeSeat({ id: "gm-6f1c" }), makeSeat({ id: "ana", role: "player" })],
				9,
			),
		});
		catchUpMock.mockImplementation(async (_tableId, after) =>
			makeCatchUpPage({ headSeq: after, mySeatId: "ana" }),
		);
		await socket.closedByServer(1012);
		expect(wsTicketMock).toHaveBeenCalledTimes(1);
		expect(store.getState().connection.status).toBe("reconnecting");
		socket.emit("open");
		await flush();

		expect(table()).toMatchObject({ status: "ready", mySeatId: "ana" });
		expect(seqs()).toEqual([1, 2, 3]);
		expect(store.getState().connection.status).toBe("open");
	});

	it("the real partysocket asks for no ticket after the close code, and does after another", async () => {
		await useRealPartysocket();
		getSnapshotMock.mockResolvedValue(snapshotOf(A, [1, 2]));
		await store.dispatch(openTable(A));
		vi.useFakeTimers();
		try {
			stops.push(connectTable(A));
			await vi.advanceTimersByTimeAsync(0);
			BrowserSocket.last.closedByServer(1012);
			await vi.advanceTimersByTimeAsync(5_000);
			expect(wsTicketMock).toHaveBeenCalledTimes(2);

			BrowserSocket.last.closedByServer(SEAT_MOVED_CLOSE);
			await vi.advanceTimersByTimeAsync(120_000);
			expect(wsTicketMock).toHaveBeenCalledTimes(2);
			expect(table()).toMatchObject({ status: "error", loadError: "seat_moved" });
		} finally {
			vi.useRealTimers();
			vi.unstubAllGlobals();
		}
	});
});

describe("the version of the page (T-02.1-02-01)", () => {
	it("is in the address of every attempt, beside the ticket", async () => {
		stops.push(connectTable(A));
		await lastSocket().attempt();
		const address = new URL(lastSocket().address, "ws://mesa.test");
		expect(address.pathname).toBe(`/api/tables/${A}/ws`);
		expect([...address.searchParams].sort()).toEqual([
			["t", "ticket"],
			["v", String(PROTOCOL_VERSION)],
		]);
	});

	it("a page the new server refuses goes on trying, reads nothing and keeps the band", async () => {
		await useRealPartysocket();
		getSnapshotMock.mockResolvedValue(snapshotOf(A, [1, 2]));
		await store.dispatch(openTable(A));
		vi.useFakeTimers();
		try {
			stops.push(connectTable(A));
			await vi.advanceTimersByTimeAsync(0);
			BrowserSocket.last.opened();
			await vi.advanceTimersByTimeAsync(0);
			expect(store.getState().connection.status).toBe("open");
			for (const read of [getSnapshotMock, getChapterPageMock, catchUpMock]) read.mockClear();
			wsTicketMock.mockClear();

			const seen = new Set<string>();
			BrowserSocket.refused = true;
			BrowserSocket.last.closedByServer(1012);
			stops.push(store.subscribe(() => void seen.add(store.getState().connection.status)));
			const band = () => bannerState(store.getState().connection, Date.now());

			await vi.advanceTimersByTimeAsync(3_000);
			expect(band()).toBe("reconnecting");
			await vi.advanceTimersByTimeAsync(27_000);
			expect(band()).toBe("failed");
			const attempts = wsTicketMock.mock.calls.length;
			expect(attempts).toBeGreaterThan(1);

			await vi.advanceTimersByTimeAsync(300_000);
			expect(band()).toBe("failed");
			expect(wsTicketMock.mock.calls.length).toBeGreaterThan(attempts);
			expect([...seen]).toEqual(["reconnecting"]);
			for (const read of [getSnapshotMock, getChapterPageMock, catchUpMock]) {
				expect(read).not.toHaveBeenCalled();
			}
			// The messages it already had stay on the screen.
			expect(seqs()).toEqual([1, 2]);
		} finally {
			for (const stop of stops) stop();
			vi.useRealTimers();
			vi.unstubAllGlobals();
		}
	});
});

describe("reconnectNow (WR-51)", () => {
	it("swaps in a fresh socket right away instead of waiting for the backoff", async () => {
		getSnapshotMock.mockResolvedValue(snapshotOf(A, [1]));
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
		await flush();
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
