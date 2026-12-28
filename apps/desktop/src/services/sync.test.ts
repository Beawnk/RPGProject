import {
	CATCH_UP_RETRY_MS,
	currentExcerpt,
	type CatchUpPage,
	type FeedPage,
	type Snapshot,
	type TableEvent,
} from "@rpg/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, catchUp, getChapterPage, getSnapshot, isFinalRefusal } from "@/services/api";
import { connectionLost, connectionOpened } from "@/store/connectionSlice";
import { makeStore, type AppStore } from "@/store/store";
import {
	chaptersUpdated,
	eventsReceived,
	openTable,
	snapshotLoaded,
	syncAdvanced,
} from "@/store/tableSlice";
import {
	makeCatchUpPage,
	makeChapter,
	makeChapterList,
	makeEvent,
	makePage,
	makeSeat,
	makeSeatList,
	makeSnapshot,
	textOf,
	type EventInput,
} from "@/test/fixtures";
import { AWAY_SEATS, fakeRoom, playBefore, playWhileAway, type Push } from "@/test/fakeRoom";
import { buildFeedRows } from "@/features/feed/rows";
import { startSync, type Sync } from "./sync";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, getSnapshot: vi.fn(), getChapterPage: vi.fn(), catchUp: vi.fn() };
});

const getSnapshotMock = vi.mocked(getSnapshot);
const getChapterPageMock = vi.mocked(getChapterPage);
const catchUpMock = vi.mocked(catchUp);

const A = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";

const event = (seq: number, overrides: EventInput = {}) =>
	makeEvent({ seq, body: `#${seq}`, createdAt: seq, ...overrides });
const pageOf = (events: TableEvent[], overrides: Partial<CatchUpPage> = {}) =>
	makeCatchUpPage({ events, ...overrides });
const offline = () => Promise.reject(new ApiError("network"));

/** Requests the test answers by hand, in the order they were made. */
function deferred<T>() {
	const waiting: { resolve: (value: T) => void; reject: (error: unknown) => void }[] = [];
	return {
		request: () => new Promise<T>((resolve, reject) => waiting.push({ resolve, reject })),
		answer: (index: number, value: T) => waiting[index]!.resolve(value),
		refuse: (index: number, error: unknown) => waiting[index]!.reject(error),
	};
}

let store: AppStore;
let syncs: Sync[] = [];
const onRefused = vi.fn();

const table = () => store.getState().table;
const storySeqs = () => table().feed.story?.events.map((e) => e.seq);
const cursor = () => table().feed.syncedThrough;
const connection = () => store.getState().connection;
const flush = () => vi.advanceTimersByTimeAsync(0);

function start(): Sync {
	const { dispatch, getState } = store;
	const sync = startSync({ tableId: A, dispatch, getState, onRefused });
	syncs.push(sync);
	return sync;
}

/** The table is on screen up to seq 100 and the connection just dropped. */
function openThenDrop(snapshot: Partial<Snapshot> = {}): void {
	store.dispatch(snapshotLoaded(makeSnapshot({ events: [event(99), event(100)], ...snapshot })));
	store.dispatch(connectionOpened(Date.now()));
	store.dispatch(connectionLost(Date.now()));
}

beforeEach(() => {
	vi.useFakeTimers();
	getSnapshotMock.mockReset();
	getChapterPageMock.mockReset();
	catchUpMock.mockReset();
	onRefused.mockReset();
	store = makeStore();
	store.dispatch(openTable.pending("request", A));
});

afterEach(() => {
	for (const sync of syncs) sync.stop();
	syncs = [];
	vi.useRealTimers();
});

describe("startSync, first opening", () => {
	it("reads the snapshot and becomes live", async () => {
		getSnapshotMock.mockResolvedValue(makeSnapshot({ events: [event(1), event(2)] }));
		const sync = start();
		expect(sync.live()).toBe(false);
		await flush();
		expect(sync.live()).toBe(true);
		expect(storySeqs()).toEqual([1, 2]);
		expect(cursor()).toBe(2);
		expect(catchUpMock).not.toHaveBeenCalled();
	});

	it("catches up instead when openTable's snapshot got there first (WR-01)", async () => {
		const snapshots = deferred<Snapshot>();
		getSnapshotMock.mockImplementation(snapshots.request);
		catchUpMock.mockResolvedValue(pageOf([event(3)]));
		const sync = start();
		store.dispatch(snapshotLoaded(makeSnapshot({ events: [event(1), event(2)] })));
		snapshots.answer(0, makeSnapshot({ events: [event(1), event(2)] }));
		await flush();
		expect(catchUpMock).toHaveBeenCalledExactlyOnceWith(A, 2);
		expect(storySeqs()).toEqual([1, 2, 3]);
		expect(sync.live()).toBe(true);
	});

	it("asks for a failed snapshot again after 3 s", async () => {
		getSnapshotMock.mockImplementationOnce(offline);
		getSnapshotMock.mockResolvedValue(makeSnapshot({ events: [event(1)] }));
		const sync = start();
		await vi.advanceTimersByTimeAsync(CATCH_UP_RETRY_MS - 1);
		expect(getSnapshotMock).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(1);
		expect(getSnapshotMock).toHaveBeenCalledTimes(2);
		expect(sync.live()).toBe(true);
	});
});

describe("startSync after a drop (FEED-08, Phase 2 D-27)", () => {
	it("walks the pages by scannedThrough and only then says the connection is back", async () => {
		openThenDrop();
		const pages = deferred<CatchUpPage>();
		catchUpMock.mockImplementation(pages.request);
		const sync = start();
		await flush();
		expect(catchUpMock).toHaveBeenLastCalledWith(A, 100);

		// 200 hidden rows: nothing to show, and the cursor still moves.
		pages.answer(0, pageOf([], { scannedThrough: 300, headSeq: 320 }));
		await flush();
		expect(catchUpMock).toHaveBeenLastCalledWith(A, 300);
		expect(connection().status).toBe("reconnecting");
		expect(sync.live()).toBe(false);

		pages.answer(1, pageOf([event(310), event(320)]));
		await flush();
		expect(storySeqs()).toEqual([99, 100, 310, 320]);
		expect(cursor()).toBe(320);
		expect(connection()).toMatchObject({ status: "open", lostAt: null });
		expect(connection().reconnectedAt).not.toBeNull();
		expect(sync.live()).toBe(true);
		expect(catchUpMock).toHaveBeenCalledTimes(2);
		expect(getSnapshotMock).not.toHaveBeenCalled();
	});

	it("shows a frame that arrives during the loop once", async () => {
		openThenDrop();
		const pages = deferred<CatchUpPage>();
		catchUpMock.mockImplementation(pages.request);
		start();
		await flush();
		store.dispatch(eventsReceived({ tableId: A, events: [event(103)] }));
		expect(storySeqs()).toEqual([99, 100, 103]);
		expect(cursor()).toBe(100);

		pages.answer(0, pageOf([event(101), event(102), event(103)]));
		await flush();
		expect(storySeqs()).toEqual([99, 100, 101, 102, 103]);
	});

	it("tries a failed page again after 3 s, from the same cursor, and stays 'reconnecting'", async () => {
		openThenDrop();
		catchUpMock.mockResolvedValueOnce(pageOf([event(101)], { scannedThrough: 300, headSeq: 301 }));
		catchUpMock.mockImplementationOnce(offline);
		catchUpMock.mockImplementationOnce(() => Promise.reject(new ApiError("rate_limited")));
		catchUpMock.mockResolvedValue(pageOf([event(301)]));
		start();
		await vi.advanceTimersByTimeAsync(CATCH_UP_RETRY_MS - 1);
		expect(catchUpMock.mock.calls).toEqual([
			[A, 100],
			[A, 300],
		]);
		await vi.advanceTimersByTimeAsync(1);
		expect(catchUpMock).toHaveBeenCalledTimes(3);
		expect(connection().status).toBe("reconnecting");

		await vi.advanceTimersByTimeAsync(CATCH_UP_RETRY_MS);
		expect(catchUpMock).toHaveBeenCalledTimes(4);
		expect(catchUpMock).toHaveBeenLastCalledWith(A, 300);
		expect(storySeqs()).toEqual([99, 100, 101, 301]);
		expect(connection().status).toBe("open");
	});

	it("takes the lists of a page only when they are newer than the ones held", async () => {
		openThenDrop({ seats: makeSeatList([makeSeat({ displayName: "Bea" })], 3) });
		const pages = deferred<CatchUpPage>();
		catchUpMock.mockImplementation(pages.request);
		start();
		await flush();
		const pushed = makeChapterList(
			[makeChapter({ closedAt: 5 }), makeChapter({ number: 2, openedAt: 5 })],
			2,
		);
		store.dispatch(chaptersUpdated({ tableId: A, chapters: pushed }));
		pages.answer(
			0,
			pageOf([event(101)], {
				seats: makeSeatList([makeSeat({ displayName: "Velha" })], 2),
				chapters: makeChapterList([makeChapter()], 1),
			}),
		);
		await flush();
		expect(table().seats[0]!.displayName).toBe("Bea");
		expect(table().feed.viewedChapter).toBe(2);
		expect(table().feed.chapters).toEqual(pushed.items);
	});

	it.each([
		["shows it before saying the connection is back", true],
		["says the connection is back when that read fails, and the feed shows why", false],
	])("a session on screen with nothing loaded: %s", async (_, works) => {
		const closed1 = makeChapter({ closedAt: 5 });
		openThenDrop({
			chapters: makeChapterList([closed1, makeChapter({ number: 2, openedAt: 5 })], 2),
			story: { chapterNumber: 2, page: makePage([event(100, { chapterNumber: 2 })]) },
		});
		// While away the GM went back to Sessão 1, whose messages this screen never loaded.
		const chapters = makeChapterList(
			[makeChapter(), makeChapter({ number: 2, openedAt: 5, closedAt: 9 })],
			3,
		);
		catchUpMock.mockResolvedValue(pageOf([event(102)], { chapters }));
		const pages = deferred<FeedPage>();
		getChapterPageMock.mockImplementation(pages.request);
		const sync = start();
		await flush();
		expect(getChapterPageMock.mock.calls).toEqual([[A, 1, { from: undefined }]]);
		expect(table().feed.viewedChapter).toBe(1);
		expect(connection().status).toBe("reconnecting");
		expect(sync.live()).toBe(true);

		if (works) pages.answer(0, makePage([event(50), event(102)]));
		else pages.refuse(0, new ApiError("network"));
		await flush();
		expect(storySeqs()).toEqual(works ? [50, 102] : undefined);
		expect(table().feedError).toBe(works ? null : "story");
		expect(connection().status).toBe("open");
		expect(getSnapshotMock).not.toHaveBeenCalled();
	});
});

describe("the one who dropped ends like the one who did not (FEED-08 backstop, Phase 2 D-27)", () => {
	/** What services/socket.ts does with a frame of a live connection. */
	function takeLive(client: AppStore, push: Push): void {
		if (push.type === "chapters") {
			client.dispatch(chaptersUpdated({ tableId: A, chapters: push.chapters }));
			return;
		}
		client.dispatch(eventsReceived({ tableId: A, events: push.events }));
		const through = Math.max(...push.events.map((item) => item.seq));
		client.dispatch(syncAdvanced({ tableId: A, through }));
	}

	function drawnRows(client: AppStore) {
		const { feed, seats } = client.getState().table;
		const chapter = feed.chapters.find((item) => item.number === feed.viewedChapter)!;
		return [
			buildFeedRows(feed.story!, chapter, seats, Date.now()),
			buildFeedRows(feed.conversation!, null, seats, Date.now()),
		];
	}

	/** What the quote of each answer on screen says (FEED-11), or null for none. */
	function drawnQuotes(client: AppStore) {
		const { feed } = client.getState().table;
		return drawnRows(client).map((rows) =>
			rows.flatMap((row) =>
				row.kind === "event"
					? [row.event.reply && [row.event.reply.seq, currentExcerpt(feed, row.event.reply)]]
					: [],
			),
		);
	}

	it("draws the same quotes, of messages edited later, hidden, or no longer in the window (FEED-11)", async () => {
		const viewer = AWAY_SEATS.find((seat) => seat.id === "ana")!;
		const room = fakeRoom({ seats: AWAY_SEATS, viewer, pageSize: 2 });
		const [story, mine, talk] = playBefore(room);
		// The window starts after the first message: its edits wait, with nowhere to go.
		const whole = room.snapshot();
		const held = whole.story!.page.events.filter((item) => item.seq !== story!.seq);
		const page = makePage(held, { hasMoreBefore: true });
		const opened = { ...whole, story: { ...whole.story!, page } };
		const stayed = makeStore();
		stayed.dispatch(openTable.pending("request", A));
		for (const client of [stayed, store]) client.dispatch(snapshotLoaded(opened));
		store.dispatch(connectionOpened(Date.now()));
		store.dispatch(connectionLost(Date.now()));

		room.pushes.length = 0;
		const ooc = { type: "ooc" as const, chapterNumber: null, seatId: "bia" };
		room.say({ seatId: "gm", body: "Ninguém responde." }, story!.seq);
		room.say({ type: "speech", seatId: "bia", body: "Cuidado!" }, mine!.seq);
		room.say({ ...ooc, body: "Vamos!" }, talk!.seq);
		room.edit(story!, "A porta bate.");
		room.edit(mine!, "Empurro a porta.");
		room.edit(talk!, "Vamos começar?");
		const hidden = room.say({
			type: "speech",
			seatId: "bia",
			body: "psiu",
			audience: { kind: "whisper", to: ["caio"] },
		});
		room.say({ seatId: "gm", body: "O vento para." }, hidden.seq);
		room.edit(hidden, "psiu!");
		for (const push of room.pushes) takeLive(stayed, push);

		catchUpMock.mockImplementation(async (_, after) => room.catchUp(after));
		start();
		await flush();
		expect(connection()).toMatchObject({ status: "open", lostAt: null });

		expect(drawnQuotes(store)).toEqual(drawnQuotes(stayed));
		expect(drawnQuotes(store)).toEqual([
			[null, [story!.seq, "A porta bate."], [mine!.seq, "Empurro a porta."], null],
			[null, [talk!.seq, "Vamos começar?"]],
		]);
	});

	it.each([
		{ ending: "reopened", viewer: "ana", pageSize: 200 },
		{ ending: "reopened", viewer: "ana", pageSize: 4 },
		{ ending: "reopened", viewer: "gm", pageSize: 3 },
		{ ending: "next", viewer: "ana", pageSize: 200 },
		{ ending: "next", viewer: "ana", pageSize: 4 },
		{ ending: "next", viewer: "gm", pageSize: 3 },
	] as const)("$viewer, session $ending, $pageSize rows a page", async (scenario) => {
		const viewer = AWAY_SEATS.find((seat) => seat.id === scenario.viewer)!;
		const room = fakeRoom({ seats: AWAY_SEATS, viewer, pageSize: scenario.pageSize });
		const before = playBefore(room);
		const stayed = makeStore();
		stayed.dispatch(openTable.pending("request", A));
		for (const client of [stayed, store]) client.dispatch(snapshotLoaded(room.snapshot()));
		store.dispatch(connectionOpened(Date.now()));
		store.dispatch(connectionLost(Date.now()));

		const atDrop = room.headSeq();
		room.pushes.length = 0;
		playWhileAway(room, before, scenario.ending);
		for (const push of room.pushes) takeLive(stayed, push);

		// One page at a time: the connection is not said to be back before the last one.
		const answers = deferred<CatchUpPage>();
		catchUpMock.mockImplementation(answers.request);
		start();
		const pages = Math.ceil((room.headSeq() - atDrop) / scenario.pageSize);
		for (let i = 0; i < pages; i++) {
			await flush();
			expect(catchUpMock).toHaveBeenCalledTimes(i + 1);
			expect(connection().status).toBe("reconnecting");
			expect(connection().reconnectedAt).toBeNull();
			answers.answer(i, room.catchUp(catchUpMock.mock.calls[i]![1]));
		}
		await flush();
		expect(connection()).toMatchObject({ status: "open", lostAt: null });
		expect(connection().reconnectedAt).not.toBeNull();
		expect(catchUpMock).toHaveBeenCalledTimes(pages);
		expect(getSnapshotMock).not.toHaveBeenCalled();
		expect(getChapterPageMock).not.toHaveBeenCalled();

		expect(store.getState().table.feed).toEqual(stayed.getState().table.feed);
		expect(drawnRows(store)).toEqual(drawnRows(stayed));
		for (const rows of drawnRows(store)) {
			const keys = rows.map((row) => row.key);
			expect(new Set(keys).size).toBe(keys.length);
		}
		// And it is what the table says now, not two clients wrong in the same way.
		const bodies = drawnRows(store).map((rows) =>
			rows.flatMap((row) => (row.kind === "event" && textOf(row.event) ? [textOf(row.event)] : [])),
		);
		const whisper = scenario.viewer === "gm" ? ["psiu!"] : [];
		expect(bodies).toEqual([
			scenario.ending === "next"
				? ["Amanhece."]
				: [
						"A porta bate.",
						"Abro a porta.",
						"O vento para.",
						"Só você escuta.",
						...whisper,
						"Olá!",
						"Amanhece.",
					],
			["Vamos começar?", "A Ana caiu"],
		]);
		expect(table().feed.chapters[0]!.title).toBe("O porão");
		if (scenario.viewer === "ana") expect(JSON.stringify(store.getState())).not.toContain("psiu");
	});
});

describe("stop() is final", () => {
	it("a page in flight reaches nothing after it", async () => {
		openThenDrop();
		const pages = deferred<CatchUpPage>();
		catchUpMock.mockImplementation(pages.request);
		const sync = start();
		await flush();
		const before = store.getState();
		sync.stop();
		pages.answer(0, pageOf([event(101)]));
		await flush();
		expect(store.getState()).toBe(before);
		expect(sync.live()).toBe(false);
		expect(catchUpMock).toHaveBeenCalledTimes(1);
	});

	it("clears the retry timer", async () => {
		openThenDrop();
		catchUpMock.mockImplementation(offline);
		const sync = start();
		await flush();
		expect(vi.getTimerCount()).toBe(1);
		sync.stop();
		expect(vi.getTimerCount()).toBe(0);
		await vi.advanceTimersByTimeAsync(CATCH_UP_RETRY_MS * 2);
		expect(catchUpMock).toHaveBeenCalledTimes(1);
	});

	it("a live sync is not live any more", async () => {
		getSnapshotMock.mockResolvedValue(makeSnapshot({ events: [event(1)] }));
		const sync = start();
		await flush();
		expect(sync.live()).toBe(true);
		sync.stop();
		expect(sync.live()).toBe(false);
	});
});

describe("a refusal that will not change", () => {
	it("knows which codes end the connection", () => {
		expect(isFinalRefusal("not_member")).toBe(true);
		expect(isFinalRefusal("table_not_found")).toBe(true);
		expect(isFinalRefusal("seat_moved")).toBe(true);
		for (const code of ["network", "internal", "rate_limited", "unauthorized"] as const) {
			expect(isFinalRefusal(code), code).toBe(false);
		}
	});

	it.each(["not_member", "table_not_found", "seat_moved"] as const)(
		"a page refused with %s is reported once and never asked again",
		async (code) => {
			openThenDrop();
			catchUpMock.mockRejectedValue(new ApiError(code));
			const sync = start();
			await vi.advanceTimersByTimeAsync(CATCH_UP_RETRY_MS * 5);
			expect(onRefused.mock.calls).toEqual([[code]]);
			expect(catchUpMock).toHaveBeenCalledTimes(1);
			expect(sync.live()).toBe(false);
			expect(vi.getTimerCount()).toBe(0);
		},
	);

	it("a refused snapshot too", async () => {
		getSnapshotMock.mockRejectedValue(new ApiError("not_member"));
		start();
		await vi.advanceTimersByTimeAsync(CATCH_UP_RETRY_MS * 5);
		expect(onRefused.mock.calls).toEqual([["not_member"]]);
		expect(getSnapshotMock).toHaveBeenCalledTimes(1);
	});

	it("a stopped sync reports nothing", async () => {
		openThenDrop();
		const pages = deferred<CatchUpPage>();
		catchUpMock.mockImplementation(pages.request);
		const sync = start();
		await flush();
		sync.stop();
		pages.refuse(0, new ApiError("not_member"));
		await flush();
		expect(onRefused).not.toHaveBeenCalled();
	});
});

describe("reload instead of catching up (Phase 2 D-33)", () => {
	it("exactly 1,000 missing events are caught up, 1,001 reload", async () => {
		openThenDrop();
		catchUpMock.mockResolvedValueOnce(pageOf([], { scannedThrough: 300, headSeq: 1100 }));
		catchUpMock.mockResolvedValueOnce(pageOf([event(1100)]));
		start();
		await flush();
		expect(getSnapshotMock).not.toHaveBeenCalled();
		expect(cursor()).toBe(1100);

		catchUpMock.mockResolvedValueOnce(pageOf([], { scannedThrough: 1300, headSeq: 2101 }));
		getSnapshotMock.mockResolvedValue(makeSnapshot({ events: [event(2101)] }));
		start();
		await flush();
		expect(getSnapshotMock).toHaveBeenCalledTimes(1);
		expect(storySeqs()).toEqual([2101]);
	});

	it("a long absence: one page, one snapshot, and what arrives meanwhile shows once", async () => {
		openThenDrop();
		catchUpMock.mockResolvedValue(pageOf([event(101)], { scannedThrough: 300, headSeq: 1500 }));
		const snapshots = deferred<Snapshot>();
		getSnapshotMock.mockImplementation(snapshots.request);
		const sync = start();
		store.dispatch(eventsReceived({ tableId: A, events: [event(1499)] }));
		await flush();
		// The old screen stays while the snapshot is on its way.
		expect(storySeqs()).toEqual([99, 100, 1499]);
		store.dispatch(
			eventsReceived({
				tableId: A,
				events: [event(1500), event(1501, { chapterNumber: null, type: "ooc" }), event(1502)],
			}),
		);
		snapshots.answer(
			0,
			makeSnapshot({
				headSeq: 1500,
				story: {
					chapterNumber: 1,
					page: makePage([event(1499), event(1500)], { hasMoreBefore: true }),
				},
				conversation: makePage([event(1400, { chapterNumber: null, type: "ooc" })]),
			}),
		);
		await flush();
		expect(storySeqs()).toEqual([1499, 1500, 1502]);
		expect(table().feed.conversation?.events.map((e) => e.seq)).toEqual([1400, 1501]);
		expect(table().feed.viewedChapter).toBe(1);
		expect(cursor()).toBe(1500);
		expect(catchUpMock).toHaveBeenCalledTimes(1);
		expect(getSnapshotMock).toHaveBeenCalledTimes(1);
		expect(sync.live()).toBe(true);
		expect(connection().status).toBe("open");
	});

	it("a chapters push between the decision and the snapshot keeps the newest session", async () => {
		openThenDrop();
		catchUpMock.mockResolvedValue(pageOf([], { scannedThrough: 300, headSeq: 1500 }));
		const snapshots = deferred<Snapshot>();
		getSnapshotMock.mockImplementation(snapshots.request);
		start();
		await flush();
		const chapters = makeChapterList(
			[makeChapter({ closedAt: 5 }), makeChapter({ number: 2, openedAt: 5 })],
			2,
		);
		store.dispatch(chaptersUpdated({ tableId: A, chapters }));
		store.dispatch(eventsReceived({ tableId: A, events: [event(1502, { chapterNumber: 2 })] }));
		snapshots.answer(0, makeSnapshot({ events: [event(1500)] }));
		await flush();
		expect(table().feed.viewedChapter).toBe(2);
		expect(storySeqs()).toEqual([1502]);
		expect(getSnapshotMock).toHaveBeenCalledTimes(1);
	});

	it("a failed snapshot of a reload is asked again, not another page", async () => {
		openThenDrop();
		catchUpMock.mockResolvedValue(pageOf([], { scannedThrough: 300, headSeq: 1500 }));
		getSnapshotMock.mockImplementationOnce(offline);
		getSnapshotMock.mockResolvedValue(makeSnapshot({ events: [event(1500)] }));
		start();
		await vi.advanceTimersByTimeAsync(CATCH_UP_RETRY_MS);
		expect(catchUpMock).toHaveBeenCalledTimes(1);
		expect(getSnapshotMock).toHaveBeenCalledTimes(2);
		expect(connection().status).toBe("open");
	});

	it("another seat in the page reloads the table with it", async () => {
		openThenDrop();
		catchUpMock.mockResolvedValue(pageOf([event(101)], { mySeatId: "p1" }));
		getSnapshotMock.mockResolvedValue(makeSnapshot({ mySeatId: "p1", events: [event(101)] }));
		start();
		await flush();
		expect(getSnapshotMock).toHaveBeenCalledTimes(1);
		expect(table().mySeatId).toBe("p1");
		expect(storySeqs()).toEqual([101]);
	});

	it("a cursor above headSeq reloads, even into older lists and a lower headSeq", async () => {
		openThenDrop({ seats: makeSeatList([makeSeat({ displayName: "Antiga" })], 9) });
		store.dispatch(syncAdvanced({ tableId: A, through: 120 }));
		catchUpMock.mockResolvedValue(pageOf([], { scannedThrough: 40, headSeq: 40 }));
		getSnapshotMock.mockResolvedValue(
			makeSnapshot({ events: [event(40)], seats: makeSeatList([makeSeat()], 1) }),
		);
		start();
		await flush();
		expect(storySeqs()).toEqual([40]);
		expect(cursor()).toBe(40);
		expect(table().seats[0]!.displayName).toBe("Bea");
	});
});
