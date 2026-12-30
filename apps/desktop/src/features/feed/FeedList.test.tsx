import { act, render, screen, fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ChapterList, FeedPage, Seat, Snapshot, TableEvent } from "@rpg/core";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Composer } from "@/features/composer/Composer";
import { seatNames } from "@/features/whisper/labels";
import { ApiError, getChapterPage, getInvite } from "@/services/api";
import { connectionChanged } from "@/store/connectionSlice";
import { makeStore, type AppStore } from "@/store/store";
import {
	chaptersUpdated,
	eventsReceived,
	feedReloadStarted,
	presenceChanged,
	showChapter,
	snapshotLoaded,
} from "@/store/tableSlice";
import { FeedList } from "./FeedList";
import { StoryTabs } from "./StoryTabs";
import {
	makeChapter,
	makeChapterList,
	makeEdit,
	makeEvent,
	makePage,
	makeSeat,
	makeSeatList,
	makeSnapshot,
	type EventInput,
} from "@/test/fixtures";
import { HOLD_MS } from "./messageAction";
import { fakeListLayout, ROW, SKELETON, VIEWPORT } from "@/test/listLayout";
import { describeMessageJumps } from "@/test/messageJumps";

// ReplyButton asks for the author's name each time it is drawn: the count of the turn tests.
vi.mock("@/features/whisper/labels", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/features/whisper/labels")>();
	return { ...actual, seatNames: vi.fn(actual.seatNames) };
});
vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, getInvite: vi.fn(), getChapterPage: vi.fn() };
});

/** The seq of each message drawn, every time it is drawn (the messages themselves are the real ones). */
const drawn = vi.hoisted(() => [] as number[]);
vi.mock("./FeedItem", async (importOriginal) => {
	const { FeedItem } = await importOriginal<typeof import("./FeedItem")>();
	return {
		FeedItem: (props: Parameters<typeof FeedItem>[0]) => {
			drawn.push(props.event.seq);
			return <FeedItem {...props} />;
		},
	};
});

const getInviteMock = vi.mocked(getInvite);
const getChapterPageMock = vi.mocked(getChapterPage);

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const NEW_MESSAGES = "Novas mensagens";
const GO_TO_END = "Ir para o fim";
const seats: Seat[] = [
	makeSeat(),
	makeSeat({ id: "p1", role: "player", displayName: "Ana", joinedAt: 2 }),
];
// Start of the current local day, so the "Hoje" divider holds on whatever day the suite runs
// (a fixed date broke this test once the clock passed midnight).
const today = new Date();
const T0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();

function event(seq: number, type: EventInput["type"], seatId: string): TableEvent {
	const tableLevel = type === "table.created" || type === "member.joined";
	return makeEvent({
		seq,
		type,
		seatId,
		body: `mensagem ${seq}`,
		createdAt: T0 + seq * 1000,
		chapterNumber: tableLevel ? null : 1,
	});
}

const story: TableEvent[] = [
	event(1, "table.created", "gm"),
	event(2, "member.joined", "p1"),
	event(3, "narration", "gm"),
	event(4, "action", "p1"),
];

/**
 * jsdom has no layout: every element reports scrollHeight 1000 and clientHeight 400 here, and
 * scrollTop is stored per element and clamped to 0..600 like a browser does.
 */
const SCROLL_HEIGHT = 1000;
const CLIENT_HEIGHT = 400;
const END = SCROLL_HEIGHT - CLIENT_HEIGHT;
const tops = new WeakMap<Element, number>();
const patched = ["scrollHeight", "clientHeight", "scrollTop", "scrollTo"] as const;
/** Every options object the feed passed to scrollTo, in order. */
let scrollToCalls: ScrollToOptions[] = [];

beforeEach(() => {
	getInviteMock.mockReset();
	getInviteMock.mockReturnValue(new Promise(() => {}));
	Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
		configurable: true,
		get: () => SCROLL_HEIGHT,
	});
	Object.defineProperty(HTMLElement.prototype, "clientHeight", {
		configurable: true,
		get: () => CLIENT_HEIGHT,
	});
	Object.defineProperty(HTMLElement.prototype, "scrollTop", {
		configurable: true,
		get(this: HTMLElement) {
			return tops.get(this) ?? 0;
		},
		set(this: HTMLElement, value: number) {
			tops.set(this, Math.max(0, Math.min(value, END)));
		},
	});
	// Like a browser: any behavior but "smooth" jumps at once; a smooth glide leaves the
	// position alone so each test drives its frames with scrollReaderTo.
	scrollToCalls = [];
	Object.defineProperty(HTMLElement.prototype, "scrollTo", {
		configurable: true,
		writable: true,
		value(this: HTMLElement, options: ScrollToOptions) {
			scrollToCalls.push(options);
			if (options.behavior !== "smooth") this.scrollTop = options.top ?? this.scrollTop;
		},
	});
});

afterEach(() => {
	for (const key of patched) {
		delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
	}
	vi.unstubAllGlobals();
});

/** jsdom has no matchMedia: stub the OS "reduce motion" setting for one test. */
function prefersReducedMotion(reduce: boolean) {
	vi.stubGlobal("matchMedia", (query: string) => ({
		matches: reduce && query === "(prefers-reduced-motion: reduce)",
		media: query,
	}));
}

const onOpenChapter = vi.fn();

function setup(
	mySeatId: "gm" | "p1",
	events: TableEvent[] = story,
	chapters: ChapterList = makeChapterList([makeChapter({ openedAt: T0 })]),
): AppStore {
	const store = makeStore();
	const snapshot: Snapshot = makeSnapshot({
		table: { id: TABLE_ID, name: "A Sala Escura", createdAt: T0 },
		mySeatId,
		seats: makeSeatList(seats),
		events,
		chapters,
	});
	store.dispatch(snapshotLoaded(snapshot));
	render(
		<Provider store={store}>
			<FeedList onOpenChapter={onOpenChapter} />
		</Provider>,
	);
	return store;
}

const log = () => screen.getByRole("log", { name: "Mensagens da mesa" });

/** The scroller reaches `top` (the reader scrolling, or a frame of a smooth glide). */
function scrollReaderTo(top: number) {
	const element = log();
	element.scrollTop = top;
	fireEvent.scroll(element);
}

function receive(store: AppStore, ...events: TableEvent[]) {
	act(() => {
		store.dispatch(eventsReceived({ tableId: TABLE_ID, events }));
	});
}

describe("FeedList column (UI-SPEC Feed)", () => {
	it("is a polite log labeled 'Mensagens da mesa' with a day divider", () => {
		setup("gm");
		expect(log()).toHaveAttribute("aria-live", "polite");
		expect(screen.getByText("Hoje")).toBeInTheDocument();
		expect(screen.getByText("mensagem 3")).toBeInTheDocument();
	});

	it("opens at the end of the feed", () => {
		setup("gm");
		expect(log().scrollTop).toBe(END);
	});
});

describe("FeedList scrolling with 'Novas mensagens'", () => {
	it("keeps following when the reader is within 80px of the end", () => {
		const store = setup("gm");
		scrollReaderTo(END - 80);
		receive(store, event(5, "speech", "p1"));
		expect(log().scrollTop).toBe(END);
		expect(screen.queryByRole("button", { name: NEW_MESSAGES })).toBeNull();
	});

	it("keeps the position and shows 'Novas mensagens' when the reader scrolled up", async () => {
		const store = setup("gm");
		scrollReaderTo(END - 81);
		receive(store, event(5, "speech", "p1"));
		expect(log().scrollTop).toBe(END - 81);
		const button = screen.getByRole("button", { name: NEW_MESSAGES });

		await userEvent.setup().click(button);
		expect(scrollToCalls.at(-1)).toEqual({ top: SCROLL_HEIGHT, behavior: "smooth" });
		expect(screen.queryByRole("button", { name: NEW_MESSAGES })).toBeNull();
		scrollReaderTo(END);
		expect(log().scrollTop).toBe(END);
		expect(screen.queryByRole("button", { name: NEW_MESSAGES })).toBeNull();
	});

	it("hides 'Novas mensagens' when the reader scrolls back to the end", () => {
		const store = setup("gm");
		scrollReaderTo(100);
		receive(store, event(5, "speech", "p1"));
		expect(screen.getByRole("button", { name: NEW_MESSAGES })).toBeInTheDocument();
		scrollReaderTo(END);
		expect(screen.queryByRole("button", { name: NEW_MESSAGES })).toBeNull();
	});

	it("always goes to the end for the reader's own message, without the button", () => {
		const store = setup("gm");
		scrollReaderTo(100);
		receive(store, event(5, "narration", "gm"));
		expect(log().scrollTop).toBe(END);
		expect(screen.queryByRole("button", { name: NEW_MESSAGES })).toBeNull();
	});
});

describe("FeedList when somebody edits a message (UI-SPEC Edição chegando ao vivo)", () => {
	it("changes the text in its place: same position, no 'Novas mensagens' (backstop)", () => {
		const store = setup("p1");
		scrollReaderTo(250);
		receive(store, makeEdit(5, story[2]!, "A porta bate."));
		expect(screen.getByText("A porta bate.")).toBeInTheDocument();
		expect(screen.queryByText("mensagem 3")).toBeNull();
		expect(screen.getAllByRole("article")).toHaveLength(2);
		expect(screen.getAllByRole("article")[0]).toHaveTextContent("A porta bate.");
		expect(log().scrollTop).toBe(250);
		expect(screen.queryByRole("button", { name: NEW_MESSAGES })).toBeNull();
	});

	it("does not move while the third box of an edit is being typed in (FEED-10)", async () => {
		const together = makeEvent({
			seq: 4,
			seatId: "p1",
			createdAt: T0 + 4000,
			blocks: [
				{ type: "action", text: "Encosto na porta." },
				{ type: "speech", text: "Tem alguém aí?" },
				{ type: "action", text: "Empurro." },
			],
		});
		const store = setup("p1", [...story.slice(0, 3), together]);
		const user = userEvent.setup();
		await user.click(screen.getByRole("button", { name: "Editar mensagem" }));
		const third = screen.getByRole("textbox", { name: "Texto da ação, bloco 3 de 3" });
		await user.type(third, " Devagar.");
		scrollReaderTo(250);
		receive(store, event(5, "narration", "gm"));
		expect(log().scrollTop).toBe(250);
		expect(third).toHaveValue("Empurro. Devagar.");
		expect(third).toHaveFocus();
		expect(screen.getByRole("button", { name: NEW_MESSAGES })).toBeInTheDocument();
	});
});

describe("FeedList after a reload (Phase 2 D-33)", () => {
	it("goes to the end like a table just opened, even if the reader had scrolled up", () => {
		const store = setup("p1");
		scrollReaderTo(100);
		act(() => {
			store.dispatch(feedReloadStarted({ tableId: TABLE_ID }));
		});
		expect(log().scrollTop).toBe(100);
		act(() => {
			store.dispatch(
				snapshotLoaded(
					makeSnapshot({
						mySeatId: "p1",
						seats: makeSeatList(seats, 2),
						events: [event(1500, "narration", "gm")],
						chapters: makeChapterList([makeChapter({ openedAt: T0 })], 2),
					}),
				),
			);
		});
		expect(log().scrollTop).toBe(END);
		expect(screen.queryByRole("button", { name: NEW_MESSAGES })).not.toBeInTheDocument();
	});
});

describe("FeedList of an old session, opened at its beginning (Phase 2 D-13)", () => {
	const closing = { ...event(9, "chapter.closed", "gm"), createdAt: T0 + 9000 };

	/** Sessão 1, closed, chosen in the list: its page came from the start. */
	async function setupOld(mySeatId: "gm" | "p1" = "p1") {
		const store = makeStore();
		const chapters = makeChapterList([makeChapter({ openedAt: T0, closedAt: T0 + 9000 })], 2);
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					table: { id: TABLE_ID, name: "A Sala Escura", createdAt: T0 },
					mySeatId,
					seats: makeSeatList(seats),
					events: story,
					chapters,
				}),
			),
		);
		const chosen = { tableId: TABLE_ID, number: 1 };
		store.dispatch(showChapter.pending("request", chosen));
		const page = makePage([event(3, "narration", "gm"), event(4, "action", "p1"), closing]);
		store.dispatch(showChapter.fulfilled(page, "request", chosen));
		render(
			<Provider store={store}>
				<FeedList onOpenChapter={onOpenChapter} />
			</Provider>,
		);
		// The position is read in the first frame.
		await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
		return store;
	}

	it("starts on the line 'Sessão 1 começou', without 'Novas mensagens'", async () => {
		await setupOld();
		expect(log().scrollTop).toBe(0);
		expect(log().firstElementChild?.firstElementChild).toHaveTextContent(/^Sessão 1 começou · /);
		expect(screen.queryByRole("button", { name: NEW_MESSAGES })).toBeNull();
	});

	it("stays there when the session is reopened and something arrives, and offers the way", async () => {
		const store = await setupOld();
		receive(store, event(10, "chapter.reopened", "gm"));
		expect(log().scrollTop).toBe(0);
		expect(screen.getByRole("button", { name: NEW_MESSAGES })).toBeInTheDocument();
	});

	it("a session that fits whole on the screen is already read to its end", async () => {
		Object.defineProperty(HTMLElement.prototype, "clientHeight", {
			configurable: true,
			get: () => SCROLL_HEIGHT,
		});
		const store = await setupOld();
		receive(store, event(10, "chapter.reopened", "gm"));
		expect(screen.queryByRole("button", { name: NEW_MESSAGES })).toBeNull();
	});
});

describe("FeedList 'Novas mensagens' glide (UI-SPEC Rolagem and Movimento)", () => {
	/** The reader scrolled up to 100, someone else wrote, and the reader clicks the button. */
	async function clickNewMessages(store: AppStore) {
		scrollReaderTo(100);
		receive(store, event(5, "speech", "p1"));
		await userEvent.setup().click(screen.getByRole("button", { name: NEW_MESSAGES }));
	}

	it("reduced motion: jumps to the end ('auto') and the button goes away", async () => {
		prefersReducedMotion(true);
		const store = setup("gm");
		await clickNewMessages(store);
		expect(scrollToCalls.at(-1)).toEqual({ top: SCROLL_HEIGHT, behavior: "auto" });
		expect(log().scrollTop).toBe(END);
		expect(screen.queryByRole("button", { name: NEW_MESSAGES })).toBeNull();
	});

	it("motion allowed: glides ('smooth') with no instant jump right after the click", async () => {
		prefersReducedMotion(false);
		const store = setup("gm");
		await clickNewMessages(store);
		expect(scrollToCalls.at(-1)).toEqual({ top: SCROLL_HEIGHT, behavior: "smooth" });
		expect(log().scrollTop).toBe(100);
		expect(screen.queryByRole("button", { name: NEW_MESSAGES })).toBeNull();
	});

	it("in-between frames keep the button hidden; a message mid-glide follows to the end", async () => {
		const store = setup("gm");
		await clickNewMessages(store);
		scrollReaderTo(300);
		scrollReaderTo(500);
		expect(screen.queryByRole("button", { name: NEW_MESSAGES })).toBeNull();
		receive(store, event(6, "speech", "p1"));
		expect(screen.queryByRole("button", { name: NEW_MESSAGES })).toBeNull();
		expect(log().scrollTop).toBe(END);
	});

	it("after the glide reaches the end, scrolling up and a new message show the button again", async () => {
		const store = setup("gm");
		await clickNewMessages(store);
		scrollReaderTo(400);
		scrollReaderTo(END);
		scrollReaderTo(100);
		receive(store, event(6, "speech", "p1"));
		expect(screen.getByRole("button", { name: NEW_MESSAGES })).toBeInTheDocument();
	});

	it("the reader takes over with the wheel mid-glide: their position counts again", async () => {
		const store = setup("gm");
		await clickNewMessages(store);
		scrollReaderTo(300);
		fireEvent.wheel(log());
		scrollReaderTo(200);
		receive(store, event(6, "speech", "p1"));
		expect(screen.getByRole("button", { name: NEW_MESSAGES })).toBeInTheDocument();
	});

	it("a glide that ends away from the end (scrollend) counts as scrolled up", async () => {
		const store = setup("gm");
		await clickNewMessages(store);
		scrollReaderTo(300);
		fireEvent(log(), new Event("scrollend"));
		receive(store, event(6, "speech", "p1"));
		expect(screen.getByRole("button", { name: NEW_MESSAGES })).toBeInTheDocument();
	});
});

describe("FeedList older messages (UI-SPEC Paginação)", () => {
	const LOADING = "Carregando mensagens anteriores…";
	const FAILED = "Não foi possível carregar as mensagens anteriores.";
	const story = (from: number, to: number) =>
		Array.from({ length: to - from + 1 }, (_, i) => event(from + i, "narration", "p1"));

	let layout: ReturnType<typeof fakeListLayout>;
	/** Page requests the test answers by hand, in the order they were made. */
	let pages: { resolve: (page: FeedPage) => void; reject: (error: unknown) => void }[];

	beforeEach(() => {
		// Over the fixed numbers above: here every row has a height.
		layout = fakeListLayout();
		pages = [];
		getChapterPageMock.mockReset();
		getChapterPageMock.mockImplementation(
			() => new Promise((resolve, reject) => pages.push({ resolve, reject })),
		);
	});
	afterEach(() => layout.restore());

	/** The end of a long session: messages 101 to 150, with older ones to load. */
	function setupLong() {
		const store = makeStore();
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					table: { id: TABLE_ID, name: "A Sala Escura", createdAt: T0 },
					mySeatId: "gm",
					seats: makeSeatList(seats),
					chapters: makeChapterList([makeChapter({ openedAt: T0 })]),
					headSeq: 150,
					story: { chapterNumber: 1, page: makePage(story(101, 150), { hasMoreBefore: true }) },
				}),
			),
		);
		render(
			<Provider store={store}>
				<FeedList onOpenChapter={onOpenChapter} />
			</Provider>,
		);
		return store;
	}

	/** Distance of a message from the top of the visible area. */
	const offsetOf = (seq: number) =>
		screen.getByText(`mensagem ${seq}`).closest("[data-feed-row]")!.getBoundingClientRect().top;
	const answer = (page: FeedPage, index = pages.length - 1) =>
		act(async () => pages[index]!.resolve(page));
	const fail = () => act(async () => pages.at(-1)!.reject(new ApiError("network")));

	it("opens at the end and asks for nothing by itself", () => {
		setupLong();
		// "Hoje" plus 50 messages.
		expect(log().scrollTop).toBe(51 * ROW - VIEWPORT);
		expect(getChapterPageMock).not.toHaveBeenCalled();
		expect(log()).toHaveClass("[overflow-anchor:none]");
	});

	it("asks once within 200px of the top, for what is before the window; at 201px it does not", () => {
		setupLong();
		scrollReaderTo(201);
		expect(getChapterPageMock).not.toHaveBeenCalled();
		scrollReaderTo(200);
		expect(getChapterPageMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 1, { before: 101 });
	});

	it("while it loads: two blocks, the text for screen readers and no second request", () => {
		setupLong();
		scrollReaderTo(150);
		const blocks = screen.getByTestId("page-skeleton").querySelectorAll('[data-slot="skeleton"]');
		expect(blocks).toHaveLength(2);
		for (const block of blocks) expect(block).toHaveClass("h-14");
		expect(screen.getByText(LOADING)).toHaveClass("sr-only");
		expect(log().firstElementChild?.firstElementChild).toBe(screen.getByTestId("page-skeleton"));

		scrollReaderTo(80);
		scrollReaderTo(0);
		expect(getChapterPageMock).toHaveBeenCalledTimes(1);
	});

	it("the message being read stays in place when the blocks show and when the page enters", async () => {
		const store = setupLong();
		// "Hoje" is above: message 102 is the first one in sight, 30px of it already gone.
		scrollReaderTo(230 - 30);
		expect(offsetOf(102)).toBe(0);
		expect(log().scrollTop).toBe(200 + SKELETON);

		// The reader goes on scrolling while it loads.
		scrollReaderTo(170 + SKELETON);
		expect(offsetOf(102)).toBe(30);
		await answer(makePage(story(51, 100), { hasMoreBefore: true, hasMoreAfter: true }));
		expect(screen.queryByTestId("page-skeleton")).toBeNull();
		expect(offsetOf(102)).toBe(30);
		expect(log().scrollTop).toBe(170 + 50 * ROW);
		expect(store.getState().table.feed.story?.events).toHaveLength(100);
	});

	it("a page changes nothing at the other end: no button, and new messages still announce it", async () => {
		const store = setupLong();
		scrollReaderTo(150);
		await answer(makePage(story(51, 100), { hasMoreBefore: true, hasMoreAfter: true }));
		expect(screen.queryByRole("button", { name: NEW_MESSAGES })).toBeNull();
		const before = log().scrollTop;
		receive(store, event(151, "speech", "p1"));
		expect(log().scrollTop).toBe(before);
		expect(screen.getByRole("button", { name: NEW_MESSAGES })).toBeInTheDocument();
	});

	it("the next page is asked for from the new beginning", async () => {
		setupLong();
		scrollReaderTo(200);
		await answer(makePage(story(51, 100), { hasMoreBefore: true, hasMoreAfter: true }));
		expect(getChapterPageMock).toHaveBeenCalledTimes(1);
		scrollReaderTo(200);
		expect(getChapterPageMock).toHaveBeenLastCalledWith(TABLE_ID, 1, { before: 51 });
	});

	it("the last page brings 'Sessão 1 começou', and nothing more is asked for", async () => {
		setupLong();
		expect(screen.queryByText(/^Sessão 1 começou/)).toBeNull();
		scrollReaderTo(200);
		await answer(makePage([event(100, "narration", "p1")], { hasMoreAfter: true }));
		expect(log().firstElementChild?.firstElementChild).toHaveTextContent(/^Sessão 1 começou · /);
		expect(offsetOf(102)).toBe(0);
		scrollReaderTo(0);
		expect(getChapterPageMock).toHaveBeenCalledTimes(1);
	});

	it("a failure is told in place, waits for 'Tentar de novo', and keeps what was loaded", async () => {
		setupLong();
		scrollReaderTo(200);
		await fail();
		expect(screen.getByText(FAILED)).toBeInTheDocument();
		expect(screen.queryByTestId("page-skeleton")).toBeNull();
		expect(offsetOf(102)).toBe(0);
		expect(screen.getByText("mensagem 150")).toBeInTheDocument();
		scrollReaderTo(100);
		scrollReaderTo(0);
		expect(getChapterPageMock).toHaveBeenCalledTimes(1);

		await userEvent.setup().click(screen.getByRole("button", { name: "Tentar de novo" }));
		expect(getChapterPageMock).toHaveBeenCalledTimes(2);
		expect(getChapterPageMock).toHaveBeenLastCalledWith(TABLE_ID, 1, { before: 101 });
		expect(screen.queryByText(FAILED)).toBeNull();
		expect(log()).toHaveFocus();
		await answer(makePage(story(51, 100), { hasMoreBefore: true, hasMoreAfter: true }));
		expect(screen.getByText("mensagem 51")).toBeInTheDocument();
	});

	it("a page that enters during the glide of 'Novas mensagens' does not stop it", async () => {
		const store = setupLong();
		scrollReaderTo(150);
		receive(store, event(151, "speech", "p1"));
		await userEvent.setup().click(screen.getByRole("button", { name: NEW_MESSAGES }));
		scrollReaderTo(1000);
		await answer(makePage(story(51, 100), { hasMoreBefore: true, hasMoreAfter: true }));
		// The same message in sight, and the glide goes on to the end, which is further now.
		expect(log().scrollTop).toBe(1000 - SKELETON + 50 * ROW);
		expect(layout.scrollToCalls).toHaveLength(2);
		expect(layout.scrollToCalls[1]).toEqual({ top: 102 * ROW, behavior: "smooth" });
		expect(getChapterPageMock).toHaveBeenCalledTimes(1);
	});

	it("a reload goes to the end, whatever was being read", async () => {
		const store = setupLong();
		scrollReaderTo(150);
		act(() => {
			store.dispatch(feedReloadStarted({ tableId: TABLE_ID }));
			store.dispatch(
				snapshotLoaded(
					makeSnapshot({
						mySeatId: "gm",
						seats: makeSeatList(seats, 2),
						chapters: makeChapterList([makeChapter({ openedAt: T0 })], 2),
						headSeq: 151,
						story: { chapterNumber: 1, page: makePage(story(100, 151), { hasMoreBefore: true }) },
					}),
				),
			);
		});
		expect(log().scrollTop).toBe(53 * ROW - VIEWPORT);
		// The page asked for the old window would leave a gap in the new one.
		await answer(makePage(story(51, 100), { hasMoreBefore: true, hasMoreAfter: true }));
		expect(screen.queryByText("mensagem 51")).toBeNull();
	});
});

describe("FeedList 'Ir para o fim' (UI-SPEC Botão flutuante da lista)", () => {
	const ROWS = 21;
	const END_OF_LIST = ROWS * ROW - VIEWPORT;
	const long = Array.from({ length: ROWS - 2 }, (_, i) => event(i + 3, "narration", "p1"));
	const button = (name: string) => screen.queryByRole("button", { name });
	let layout: ReturnType<typeof fakeListLayout>;
	beforeEach(() => {
		layout = fakeListLayout();
	});
	afterEach(() => layout.restore());

	/** The start line, "Hoje" and 19 messages, open at the end. */
	function setupList() {
		const store = setup("gm", long);
		expect(log().scrollTop).toBe(END_OF_LIST);
		return store;
	}

	it("nothing up to one height of the list from the end; above it, the button", () => {
		setupList();
		expect(button(GO_TO_END)).toBeNull();
		scrollReaderTo(END_OF_LIST - VIEWPORT);
		expect(button(GO_TO_END)).toBeNull();
		scrollReaderTo(END_OF_LIST - VIEWPORT - 1);
		expect(button(GO_TO_END)).toHaveAttribute("data-variant", "secondary");
		// After the list in the Tab order.
		expect(log().compareDocumentPosition(button(GO_TO_END)!)).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING,
		);
		scrollReaderTo(END_OF_LIST - VIEWPORT);
		expect(button(GO_TO_END)).toBeNull();
	});

	it("a list that fits in two screens never shows it, not even at its beginning", () => {
		setup("gm", long.slice(0, 6));
		scrollReaderTo(0);
		expect(button(GO_TO_END)).toBeNull();
	});

	it("one click glides to the end, the button goes away and the focus stays in the list", async () => {
		setupList();
		scrollReaderTo(0);
		await userEvent.setup().click(button(GO_TO_END)!);
		expect(layout.scrollToCalls).toEqual([{ top: ROWS * ROW, behavior: "smooth" }]);
		expect(button(GO_TO_END)).toBeNull();
		expect(log()).toHaveFocus();
		scrollReaderTo(500);
		expect(button(GO_TO_END)).toBeNull();
		scrollReaderTo(END_OF_LIST);
		expect(button(GO_TO_END)).toBeNull();
	});

	it("reduced motion: goes straight there", async () => {
		prefersReducedMotion(true);
		setupList();
		scrollReaderTo(0);
		await userEvent.setup().click(button(GO_TO_END)!);
		expect(layout.scrollToCalls).toEqual([{ top: ROWS * ROW, behavior: "auto" }]);
		expect(log().scrollTop).toBe(END_OF_LIST);
	});

	it("the reader who takes over in the middle of the way gets the button back", async () => {
		setupList();
		scrollReaderTo(0);
		await userEvent.setup().click(button(GO_TO_END)!);
		scrollReaderTo(300);
		fireEvent.wheel(log());
		scrollReaderTo(200);
		expect(button(GO_TO_END)).toBeInTheDocument();
	});

	it("a message of somebody else turns it into 'Novas mensagens', in the same place", async () => {
		const store = setupList();
		scrollReaderTo(0);
		const before = button(GO_TO_END);
		receive(store, event(30, "speech", "p1"));
		expect(button(GO_TO_END)).toBeNull();
		expect(button(NEW_MESSAGES)).toBe(before);
		expect(button(NEW_MESSAGES)).toHaveAttribute("data-variant", "default");
		await userEvent.setup().click(button(NEW_MESSAGES)!);
		expect(layout.scrollToCalls).toEqual([{ top: (ROWS + 1) * ROW, behavior: "smooth" }]);
		expect(log()).toHaveFocus();
	});

	it("an edit that pushes the end away brings the button without any scroll", () => {
		const store = setupList();
		scrollReaderTo(END_OF_LIST - VIEWPORT);
		expect(button(GO_TO_END)).toBeNull();
		layout.restore();
		layout = fakeListLayout(VIEWPORT, (child) =>
			child.textContent?.includes("bem mais longa") ? 2 * ROW : null,
		);
		log().scrollTop = END_OF_LIST - VIEWPORT;
		receive(store, makeEdit(40, long.at(-1)!, "Uma narração bem mais longa."));
		expect(button(GO_TO_END)).toBeInTheDocument();
	});
});

describe("FeedList draws a message only when it changes (deferred item 02.2-09)", () => {
	const ROWS = 21;
	const END_OF_LIST = ROWS * ROW - VIEWPORT;
	const long = Array.from({ length: ROWS - 2 }, (_, i) => event(i + 3, "narration", "p1"));
	let layout: ReturnType<typeof fakeListLayout>;
	beforeEach(() => {
		layout = fakeListLayout();
	});
	afterEach(() => layout.restore());

	/** 19 messages, one of them edited, open at the end; nothing counted yet. */
	function setupList() {
		drawn.length = 0;
		const store = setup("gm", [...long, makeEdit(25, long[4]!, "Outro texto.")]);
		expect(new Set(drawn).size).toBe(long.length);
		drawn.length = 0;
		return store;
	}

	it("leaving the end, with the button coming, and going back to it draw none", async () => {
		setupList();
		scrollReaderTo(END_OF_LIST - 80);
		scrollReaderTo(END_OF_LIST - 81);
		scrollReaderTo(0);
		await userEvent.setup().click(screen.getByRole("button", { name: GO_TO_END }));
		scrollReaderTo(END_OF_LIST);
		expect(drawn).toEqual([]);
	});

	it("a new message draws only itself, at the end or away from it", () => {
		const store = setupList();
		receive(store, event(30, "speech", "p1"));
		expect(new Set(drawn)).toEqual(new Set([30]));
		scrollReaderTo(0);
		drawn.length = 0;
		receive(store, event(31, "speech", "p1"));
		expect(screen.getByRole("button", { name: NEW_MESSAGES })).toBeInTheDocument();
		expect(new Set(drawn)).toEqual(new Set([31]));
	});

	it("an edit draws only its message, and somebody coming online draws none", () => {
		const store = setupList();
		receive(store, makeEdit(30, long[4]!, "Mais um texto."));
		expect(screen.getByText("Mais um texto.")).toBeInTheDocument();
		expect(new Set(drawn)).toEqual(new Set([long[4]!.seq]));
		drawn.length = 0;
		act(() => void store.dispatch(presenceChanged({ tableId: TABLE_ID, online: ["p1"] })));
		expect(drawn).toEqual([]);
	});
});

describe("FeedList next messages of an old session (UI-SPEC Paginação)", () => {
	const LOADING = "Carregando mais mensagens…";
	const FAILED = "Não foi possível carregar as próximas mensagens.";
	const story = (from: number, to: number, seatId = "gm") =>
		Array.from({ length: to - from + 1 }, (_, i) => event(from + i, "narration", seatId));
	const closing = (seq: number) => event(seq, "chapter.closed", "gm");
	/** scrollTop at the end of a list with this many rows. */
	const endOf = (rows: number) => rows * ROW - VIEWPORT;

	let layout: ReturnType<typeof fakeListLayout>;
	let pages: { resolve: (page: FeedPage) => void; reject: (error: unknown) => void }[];
	/** What calls back when the list changes size. */
	let resized: (() => void)[];

	beforeEach(() => {
		layout = fakeListLayout();
		pages = [];
		resized = [];
		vi.stubGlobal(
			"ResizeObserver",
			class {
				constructor(private callback: () => void) {}
				observe() {
					resized.push(this.callback);
				}
				unobserve() {}
				disconnect() {}
			},
		);
		getChapterPageMock.mockReset();
		getChapterPageMock.mockImplementation(
			() => new Promise((resolve, reject) => pages.push({ resolve, reject })),
		);
	});
	afterEach(() => layout.restore());

	const frame = () =>
		act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
	const answer = async (page: FeedPage) => {
		await act(async () => pages.at(-1)!.resolve(page));
		await frame();
	};
	const fail = () => act(async () => pages.at(-1)!.reject(new ApiError("network")));

	/** Ana reads Sessão 1, closed, from its beginning. */
	async function setupStart(first: TableEvent[], hasMoreAfter = true) {
		const store = makeStore();
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					table: { id: TABLE_ID, name: "A Sala Escura", createdAt: T0 },
					mySeatId: "p1",
					seats: makeSeatList(seats),
					chapters: makeChapterList([makeChapter({ openedAt: T0, closedAt: T0 + 9000 })], 2),
					headSeq: 300,
				}),
			),
		);
		const chosen = { tableId: TABLE_ID, number: 1 };
		store.dispatch(showChapter.pending("request", chosen));
		store.dispatch(showChapter.fulfilled(makePage(first, { hasMoreAfter }), "request", chosen));
		render(
			<Provider store={store}>
				<FeedList onOpenChapter={onOpenChapter} />
			</Provider>,
		);
		await frame();
		return store;
	}

	// The start line, "Hoje" and 50 messages.
	const ROWS = 52;

	it("asks once within 200px of the end, for what comes after; at 201px it does not", async () => {
		await setupStart(story(1, 50));
		expect(log().scrollTop).toBe(0);
		scrollReaderTo(endOf(ROWS) - 201);
		expect(getChapterPageMock).not.toHaveBeenCalled();
		scrollReaderTo(endOf(ROWS) - 200);
		expect(getChapterPageMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 1, { after: 50 });

		const blocks = screen.getByTestId("page-skeleton");
		expect(log().firstElementChild?.lastElementChild).toBe(blocks);
		expect(blocks.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
		expect(screen.getByText(LOADING)).toHaveClass("sr-only");
		scrollReaderTo(endOf(ROWS));
		expect(getChapterPageMock).toHaveBeenCalledTimes(1);
	});

	it("scrolling up from the first line asks for nothing", async () => {
		await setupStart(story(1, 50));
		scrollReaderTo(150);
		scrollReaderTo(0);
		expect(getChapterPageMock).not.toHaveBeenCalled();
	});

	it("the reader stays where they are, even at the very end and with their own message last", async () => {
		await setupStart(story(1, 50));
		scrollReaderTo(endOf(ROWS));
		const at = log().scrollTop;
		await answer(makePage(story(51, 100, "p1"), { hasMoreBefore: true, hasMoreAfter: true }));
		expect(log().scrollTop).toBe(at);
		expect(screen.queryByRole("button", { name: NEW_MESSAGES })).toBeNull();
		expect(getChapterPageMock).toHaveBeenCalledTimes(1);
		scrollReaderTo(endOf(ROWS + 50));
		expect(getChapterPageMock).toHaveBeenLastCalledWith(TABLE_ID, 1, { after: 100 });
	});

	it("the last page brings the end line, and nothing more is asked for", async () => {
		await setupStart(story(1, 50));
		expect(screen.queryByText(/^Sessão 1 encerrada/)).toBeNull();
		scrollReaderTo(endOf(ROWS));
		await answer(makePage([event(51, "speech", "p1"), closing(52)], { hasMoreBefore: true }));
		expect(log().firstElementChild?.lastElementChild).toHaveTextContent(/^Sessão 1 encerrada · /);
		scrollReaderTo(endOf(ROWS + 2));
		expect(getChapterPageMock).toHaveBeenCalledTimes(1);
	});

	it("reopened: live messages wait for the last page, then follow the older ones, each once", async () => {
		const store = await setupStart(story(1, 50));
		act(() => {
			store.dispatch(
				chaptersUpdated({
					tableId: TABLE_ID,
					chapters: makeChapterList([makeChapter({ openedAt: T0 })], 3),
				}),
			);
		});
		receive(store, event(301, "chapter.reopened", "gm"), event(302, "narration", "gm"));
		expect(screen.queryByText("mensagem 302")).toBeNull();
		expect(screen.queryByRole("button", { name: NEW_MESSAGES })).toBeNull();

		scrollReaderTo(endOf(ROWS));
		const at = log().scrollTop;
		await answer(
			makePage([...story(51, 60), closing(61), event(301, "chapter.reopened", "gm")], {
				hasMoreBefore: true,
			}),
		);
		const shown = screen.getAllByText(/^mensagem \d+$/).map((node) => node.textContent);
		expect(shown.slice(-2)).toEqual(["mensagem 60", "mensagem 302"]);
		expect(screen.getAllByText(/reabriu a sessão/)).toHaveLength(1);
		expect(log().scrollTop).toBe(at);

		// From here on it is a session like any other: the end is far, so the button offers it.
		receive(store, event(303, "narration", "gm"));
		expect(log().scrollTop).toBe(at);
		expect(screen.getByRole("button", { name: NEW_MESSAGES })).toBeInTheDocument();
	});

	it("whoever is at the real end follows the next live message", async () => {
		const store = await setupStart(story(1, 50));
		scrollReaderTo(endOf(ROWS));
		await answer(makePage([event(51, "speech", "gm")], { hasMoreBefore: true }));
		scrollReaderTo(endOf(ROWS + 1));
		receive(store, event(301, "chapter.reopened", "gm"));
		expect(log().scrollTop).toBe(endOf(ROWS + 2));
	});

	it("a live message right behind the last page does not carry the reader past it", async () => {
		const store = await setupStart(story(1, 50));
		scrollReaderTo(endOf(ROWS));
		const at = log().scrollTop;
		// No frame in between: the position was not measured yet.
		await act(async () => pages.at(-1)!.resolve(makePage(story(51, 90), { hasMoreBefore: true })));
		receive(store, event(301, "chapter.reopened", "gm"));
		expect(log().scrollTop).toBe(at);
		expect(screen.getByRole("button", { name: NEW_MESSAGES })).toBeInTheDocument();
	});

	it("a failure is told at the end, waits for 'Tentar de novo', and keeps what was loaded", async () => {
		await setupStart(story(1, 50));
		scrollReaderTo(endOf(ROWS) - 100);
		await fail();
		expect(log().firstElementChild?.lastElementChild).toHaveTextContent(FAILED);
		scrollReaderTo(endOf(ROWS));
		expect(getChapterPageMock).toHaveBeenCalledTimes(1);
		expect(screen.getByText("mensagem 50")).toBeInTheDocument();

		await userEvent.setup().click(screen.getByRole("button", { name: "Tentar de novo" }));
		expect(getChapterPageMock).toHaveBeenCalledTimes(2);
		expect(screen.queryByText(FAILED)).toBeNull();
		expect(log()).toHaveFocus();
		await answer(makePage([event(51, "speech", "gm")], { hasMoreBefore: true }));
		expect(screen.getByText("mensagem 51")).toBeInTheDocument();
	});

	describe("'Ir para o fim' with the end not loaded", () => {
		const GOING = "Indo para o fim…";
		const button = (name: string) => screen.queryByRole("button", { name });
		/** The third page of the session: 101 to 149 and its closing. */
		const last = () => makePage([...story(101, 149), closing(150)], { hasMoreBefore: true });
		/** "Hoje" and what the page brought: the start line is not loaded. */
		const LAST_ROWS = 51;
		const press = (name = GO_TO_END) => userEvent.setup().click(button(name)!);

		it("three pages, opened at the beginning: one press, one request, and the last message", async () => {
			await setupStart(story(1, 50));
			expect(log().scrollTop).toBe(0);
			await press();
			await answer(last());
			expect(getChapterPageMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 1);
			expect(screen.getByText("mensagem 149")).toBeInTheDocument();
			expect(screen.getByText(/^Sessão 1 encerrada/)).toBeInTheDocument();
			expect(log().scrollTop).toBe(endOf(LAST_ROWS));
			expect(button(GO_TO_END)).toBeNull();
			expect(log()).toHaveFocus();

			// The middle is asked for going up, and the line being read does not move.
			scrollReaderTo(200);
			expect(getChapterPageMock).toHaveBeenLastCalledWith(TABLE_ID, 1, { before: 101 });
			const at = log().scrollTop;
			await answer(makePage(story(51, 100), { hasMoreBefore: true, hasMoreAfter: true }));
			expect(screen.getByText("mensagem 51")).toBeInTheDocument();
			expect(log().scrollTop).toBe(at - SKELETON + 50 * ROW);
			expect(button(GO_TO_END)).toBeInTheDocument();
		});

		it("the position does not move while it is on its way", async () => {
			await setupStart(story(1, 50));
			scrollReaderTo(700);
			await press();
			expect(button(GOING)).toHaveAttribute("aria-disabled", "true");
			expect(button(GOING)).toHaveFocus();
			await press(GOING);
			expect(log().scrollTop).toBe(700);
			expect(layout.scrollToCalls).toEqual([]);
			expect(getChapterPageMock).toHaveBeenCalledTimes(1);
		});

		it("the reader's own scroll cancels: a late answer is dropped", async () => {
			await setupStart(story(1, 50));
			scrollReaderTo(700);
			await press();
			// An event without a move is not the reader's.
			fireEvent.scroll(log());
			expect(button(GOING)).toBeInTheDocument();
			scrollReaderTo(690);
			expect(button(GOING)).toBeNull();
			expect(button(GO_TO_END)).toBeInTheDocument();
			await answer(last());
			expect(screen.queryByText("mensagem 149")).toBeNull();
			expect(log().scrollTop).toBe(690);
		});

		it("a page that enters above or below meanwhile is not the reader scrolling", async () => {
			await setupStart(story(1, 50));
			scrollReaderTo(endOf(ROWS) - 200);
			expect(getChapterPageMock).toHaveBeenCalledTimes(1);
			await press();
			await act(async () =>
				pages[0]!.resolve(makePage(story(51, 100), { hasMoreBefore: true, hasMoreAfter: true })),
			);
			fireEvent.scroll(log());
			expect(button(GOING)).toBeInTheDocument();
			await answer(last());
			expect(log().scrollTop).toBe(endOf(LAST_ROWS));
			expect(screen.queryByText("mensagem 100")).toBeNull();
		});

		it.each(["network", "rate_limited"] as const)(
			"it failed (%s): the button says it, the position stays, and pressing it asks again",
			async (code) => {
				await setupStart(story(1, 50));
				scrollReaderTo(700);
				await press();
				await act(async () => pages.at(-1)!.reject(new ApiError(code)));
				expect(button("Erro. Tente novamente.")).toBeInTheDocument();
				expect(screen.getByRole("alert")).toHaveTextContent(
					"Erro ao ir para o fim. Tente novamente.",
				);
				expect(log().scrollTop).toBe(700);
				expect(getChapterPageMock).toHaveBeenCalledTimes(1);
				await press("Erro. Tente novamente.");
				expect(getChapterPageMock).toHaveBeenCalledTimes(2);
				expect(screen.queryByRole("alert")).toBeNull();
				await answer(last());
				expect(log().scrollTop).toBe(endOf(LAST_ROWS));
			},
		);

		it("reopened: what arrives meanwhile is at the end, and an edit shows its new text", async () => {
			const store = await setupStart(story(1, 50));
			act(() => {
				const chapters = makeChapterList([makeChapter({ openedAt: T0 })], 3);
				store.dispatch(chaptersUpdated({ tableId: TABLE_ID, chapters }));
			});
			await press();
			receive(
				store,
				event(301, "chapter.reopened", "gm"),
				event(302, "narration", "gm"),
				makeEdit(303, event(50, "narration", "gm"), "O texto novo da 50."),
			);
			expect(button(GOING)).toBeInTheDocument();
			await answer(makePage(story(50, 60), { hasMoreBefore: true }));
			expect(screen.getByText("O texto novo da 50.")).toBeInTheDocument();
			expect(screen.queryByText("mensagem 50")).toBeNull();
			expect(log().querySelector("[data-feed-row]:last-of-type")).toHaveTextContent("mensagem 302");
			// "Hoje", 50 to 60, the reopening and 302.
			expect(log().scrollTop).toBe(endOf(14));

			receive(store, event(304, "narration", "gm"));
			expect(log().scrollTop).toBe(endOf(15));
		});
	});

	describe("a window shorter than the screen", () => {
		it("asks for the next page by itself, one at a time, until the screen is full", async () => {
			// Start line, "Hoje" and one message: 300px of 400.
			await setupStart(story(1, 1));
			expect(getChapterPageMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 1, { after: 1 });
			await answer(makePage(story(2, 2), { hasMoreBefore: true, hasMoreAfter: true }));
			expect(getChapterPageMock).toHaveBeenCalledTimes(2);
			expect(getChapterPageMock).toHaveBeenLastCalledWith(TABLE_ID, 1, { after: 2 });
			await answer(makePage(story(3, 20), { hasMoreBefore: true, hasMoreAfter: true }));
			expect(getChapterPageMock).toHaveBeenCalledTimes(2);
			expect(log().scrollTop).toBe(0);
		});

		it("stops at the end of the session", async () => {
			await setupStart(story(1, 1));
			await answer(makePage([closing(2)], { hasMoreBefore: true }));
			expect(getChapterPageMock).toHaveBeenCalledTimes(1);
		});

		it("complete and still short, it is read to its end: the next live message is no news", async () => {
			const store = await setupStart(story(1, 1));
			await answer(makePage([closing(2)], { hasMoreBefore: true }));
			receive(store, event(301, "chapter.reopened", "gm"));
			expect(log().scrollTop).toBe(endOf(5));
			expect(screen.queryByRole("button", { name: NEW_MESSAGES })).toBeNull();
		});

		it("stops at a failure until 'Tentar de novo'", async () => {
			await setupStart(story(1, 1));
			await fail();
			await frame();
			expect(getChapterPageMock).toHaveBeenCalledTimes(1);
			await userEvent.setup().click(screen.getByRole("button", { name: "Tentar de novo" }));
			await answer(makePage(story(2, 2), { hasMoreBefore: true, hasMoreAfter: true }));
			expect(getChapterPageMock).toHaveBeenCalledTimes(3);
		});

		it("does the same upwards, and stays at the end", async () => {
			const store = makeStore();
			store.dispatch(
				snapshotLoaded(
					makeSnapshot({
						mySeatId: "p1",
						seats: makeSeatList(seats),
						chapters: makeChapterList([makeChapter({ openedAt: T0 })]),
						headSeq: 150,
						story: { chapterNumber: 1, page: makePage(story(150, 150), { hasMoreBefore: true }) },
					}),
				),
			);
			render(
				<Provider store={store}>
					<FeedList onOpenChapter={onOpenChapter} />
				</Provider>,
			);
			expect(getChapterPageMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 1, { before: 150 });
			await answer(makePage(story(100, 149), { hasMoreBefore: true, hasMoreAfter: true }));
			expect(getChapterPageMock).toHaveBeenCalledTimes(1);
			expect(log().scrollTop).toBe(endOf(52));
		});

		it("asks when the window grew and no longer needs to scroll", async () => {
			await setupStart(story(1, 50));
			expect(getChapterPageMock).not.toHaveBeenCalled();
			layout.restore();
			layout = fakeListLayout(ROWS * ROW + 100);
			act(() => resized.forEach((callback) => callback()));
			expect(getChapterPageMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 1, { after: 50 });
		});
	});
});

describeMessageJumps({
	channel: "story",
	ask: getChapterPageMock,
	children: (
		<StoryTabs tableId={TABLE_ID}>
			{(feed) => <FeedList onOpenChapter={onOpenChapter} {...feed} />}
		</StoryTabs>
	),
});

describe("FeedList empty states (Phase 2 UI-SPEC)", () => {
	const systemOnly = [event(1, "table.created", "gm"), event(2, "member.joined", "p1")];
	const noChapters = makeChapterList([], 0);

	it("GM, no session: 'A mesa está pronta' with 'Abrir Sessão 1' and 'Convidar jogadores'", async () => {
		onOpenChapter.mockReset();
		setup("gm", [event(1, "table.created", "gm")], noChapters);
		expect(screen.getByRole("heading", { name: "A mesa está pronta" })).toBeInTheDocument();
		expect(
			screen.getByText("Convide o grupo e abra a Sessão 1 quando quiser começar a história."),
		).toBeInTheDocument();

		await userEvent.setup().click(screen.getByRole("button", { name: "Abrir Sessão 1" }));
		expect(onOpenChapter).toHaveBeenCalledTimes(1);

		await userEvent.setup().click(screen.getByRole("button", { name: "Convidar jogadores" }));
		expect(await screen.findByRole("dialog", { name: "Convidar para a mesa" })).toBeInTheDocument();
		expect(getInviteMock).toHaveBeenCalledWith(TABLE_ID);
	});

	it("player, no session: 'A história ainda não começou', no buttons and no table-level line (D-34)", () => {
		setup("p1", systemOnly, noChapters);
		expect(
			screen.getByRole("heading", { name: "A história ainda não começou" }),
		).toBeInTheDocument();
		expect(log()).not.toHaveTextContent("Ana entrou na mesa.");
		expect(
			screen.getByText(
				"Quando o mestre abrir a Sessão 1, a história aparece aqui. Enquanto isso, dá para conversar com o grupo na Conversa.",
			),
		).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Abrir Sessão 1" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Convidar jogadores" })).toBeNull();
	});

	it("open session without messages: start line plus 'A Sessão 1 começou' with each role's text", () => {
		const opened = [...systemOnly, event(3, "chapter.opened", "gm")];
		setup("gm", opened);
		expect(screen.getByText(/^Sessão 1 começou · /)).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "A Sessão 1 começou" })).toBeInTheDocument();
		expect(screen.getByText("Escreva a primeira narração quando quiser.")).toBeInTheDocument();
	});

	it("open session without messages, player text", () => {
		setup("p1", [...systemOnly, event(3, "chapter.opened", "gm")]);
		expect(screen.getByRole("heading", { name: "A Sessão 1 começou" })).toBeInTheDocument();
		expect(
			screen.getByText(
				"Quando o mestre narrar, a história aparece aqui. Você já pode escrever o que sua personagem faz.",
			),
		).toBeInTheDocument();
	});

	it("disappears once the session has a message", () => {
		setup("p1", story);
		expect(screen.queryByRole("heading", { name: "A Sessão 1 começou" })).toBeNull();
		expect(screen.queryByRole("heading", { name: "A história ainda não começou" })).toBeNull();
	});
});

describe("FeedList session lines (FEED-06, Phase 2 D-13)", () => {
	const lines = () =>
		screen
			.getAllByText(/^Sessão \d (começou|encerrada) · /)
			.map((node) => node.textContent?.split(" · ")[0]);

	it("shows only the current session, starting with its start line", () => {
		const events = [
			event(2, "chapter.opened", "gm"),
			event(3, "narration", "gm"),
			event(4, "chapter.closed", "gm"),
			{ ...event(5, "chapter.opened", "gm"), chapterNumber: 2 },
			{ ...event(6, "narration", "gm"), chapterNumber: 2 },
		];
		const chapters = makeChapterList([
			makeChapter({ number: 1, openedAt: T0 + 2000, closedAt: T0 + 4000 }),
			makeChapter({ number: 2, openedAt: T0 + 5000 }),
		]);
		setup("p1", events, chapters);
		expect(lines()).toEqual(["Sessão 2 começou"]);
		expect(screen.getByText("mensagem 6")).toBeInTheDocument();
		expect(screen.queryByText("mensagem 3")).toBeNull();
	});

	it("ends a closed session with its end line", () => {
		const chapters = makeChapterList([makeChapter({ openedAt: T0, closedAt: T0 + 4000 })]);
		setup("p1", [event(3, "narration", "gm"), event(4, "chapter.closed", "gm")], chapters);
		expect(lines()).toEqual(["Sessão 1 começou", "Sessão 1 encerrada"]);
		expect(screen.queryByText("Nenhuma mensagem nesta sessão.")).toBeNull();
	});

	it.each(["gm", "p1"] as const)(
		"a closed session without messages says so below its lines (%s)",
		(id) => {
			const chapters = makeChapterList([makeChapter({ openedAt: T0, closedAt: T0 + 4000 })]);
			setup(id, [event(4, "chapter.closed", "gm")], chapters);
			expect(lines()).toEqual(["Sessão 1 começou", "Sessão 1 encerrada"]);
			const empty = screen.getByText("Nenhuma mensagem nesta sessão.");
			const end = screen.getByText(/^Sessão 1 encerrada/);
			expect(end.compareDocumentPosition(empty)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
			expect(screen.queryByRole("heading", { name: "A Sessão 1 começou" })).toBeNull();
		},
	);
});

describe("the message of the turn: the keyboard in the feed (Phase 2.1 UI-SPEC 'Teclado')", () => {
	const people: Seat[] = [
		...seats,
		makeSeat({ id: "p2", role: "player", displayName: "Bia", joinedAt: 3 }),
	];
	/** Fifty messages: Bia's, and every fifth one mine (Ana, who reads). */
	const talk = Array.from({ length: 50 }, (_, i) =>
		event(i + 3, "speech", (i + 3) % 5 === 0 ? "p1" : "p2"),
	);

	function open(events: TableEvent[] = talk) {
		const store = makeStore();
		store.dispatch(connectionChanged("open"));
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					table: { id: TABLE_ID, name: "A Sala Escura", createdAt: T0 },
					mySeatId: "p1",
					seats: makeSeatList(people),
					events,
					chapters: makeChapterList([makeChapter({ openedAt: T0 })]),
				}),
			),
		);
		render(
			<Provider store={store}>
				<TooltipProvider>
					<FeedList onOpenChapter={onOpenChapter} />
					<Composer tableId={TABLE_ID} />
				</TooltipProvider>
			</Provider>,
		);
		return { store, user: userEvent.setup() };
	}

	const article = (seq: number) => screen.getByText(`mensagem ${seq}`).closest("article")!;
	const button = (seq: number, name: RegExp) => within(article(seq)).getByRole("button", { name });
	const reply = (seq: number) => button(seq, /^Responder/);
	const copyOf = (seq: number) => button(seq, /^Copiar texto/);
	const editOf = (seq: number) => button(seq, /^Editar mensagem/);
	/** The messages that hold something the Tab key stops at. */
	const stops = () => [
		...new Set(
			[...log().querySelectorAll<HTMLElement>("*")]
				.filter((element) => element.tabIndex === 0)
				.map((element) => element.closest("article")),
		),
	];
	const focus = (element: HTMLElement) => act(() => element.focus());

	it("of fifty, only the last has its buttons in the Tab order", () => {
		open();
		expect(stops()).toEqual([article(52)]);
		expect(reply(52).tabIndex).toBe(0);
		expect(reply(51).tabIndex).toBe(-1);
	});

	it("a new message takes the turn when the focus is elsewhere", () => {
		const { store } = open();
		receive(store, event(53, "speech", "p2"));
		expect(stops()).toEqual([article(53)]);
	});

	it("but not while the focus is in the list", () => {
		const { store } = open();
		focus(reply(52));
		receive(store, event(53, "speech", "p2"));
		expect(stops()).toEqual([article(52)]);
		expect(reply(52)).toHaveFocus();
	});

	it("↑ and ↓ pass the turn, on the same kind of button", async () => {
		const { user } = open();
		focus(copyOf(52));
		await user.keyboard("{ArrowUp}");
		expect(copyOf(51)).toHaveFocus();
		expect(stops()).toEqual([article(51)]);
		await user.keyboard("{ArrowDown}");
		expect(copyOf(52)).toHaveFocus();
	});

	it("on the first button when the next message has not that kind", async () => {
		const { user } = open();
		focus(copyOf(52));
		await user.keyboard("{ArrowUp}{ArrowUp}");
		expect(copyOf(50)).toHaveFocus();
		focus(editOf(50));
		await user.keyboard("{ArrowUp}");
		expect(reply(49)).toHaveFocus();
	});

	it("Home and End go to the first and the last loaded", async () => {
		const { user } = open();
		focus(reply(52));
		await user.keyboard("{Home}");
		expect(reply(3)).toHaveFocus();
		await user.keyboard("{End}");
		expect(reply(52)).toHaveFocus();
	});

	it("scrolls the least that shows the message", async () => {
		const scrolled = vi.fn();
		Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
			configurable: true,
			value: scrolled,
		});
		const { user } = open();
		focus(reply(52));
		await user.keyboard("{ArrowUp}");
		expect(scrolled).toHaveBeenCalledWith({ block: "nearest" });
		delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollIntoView;
	});

	it("passing the turn draws again only the two messages involved", async () => {
		const { user } = open();
		focus(reply(52));
		vi.mocked(seatNames).mockClear();
		drawn.length = 0;
		await user.keyboard("{ArrowUp}");
		expect(reply(51)).toHaveFocus();
		expect(vi.mocked(seatNames).mock.calls.length).toBeLessThanOrEqual(2);
		expect(drawn).toEqual([]);
	});

	it("in an edit box the arrows belong to the text", async () => {
		const { user } = open();
		focus(reply(50));
		await user.click(editOf(50));
		const box = screen.getByRole("textbox", { name: "Texto da mensagem" });
		expect(box).toHaveFocus();
		await user.keyboard("{ArrowUp}{Home}");
		expect(box).toHaveFocus();
	});

	it("in the menu of a held message the arrows belong to the menu", () => {
		open();
		vi.useFakeTimers();
		const touch = { pointerType: "touch", clientX: 50, clientY: 50 };
		const held = article(51);
		fireEvent.pointerDown(held, touch);
		act(() => vi.advanceTimersByTime(HOLD_MS));
		const menu = screen.getByRole("menu");
		fireEvent.keyDown(menu, { key: "ArrowDown" });
		act(() => vi.advanceTimersByTime(1));
		expect(menu.contains(document.activeElement)).toBe(true);
		vi.useRealTimers();
	});

	it("a press on another message gives it the turn", async () => {
		const { user } = open();
		await user.click(screen.getByText("mensagem 20"));
		expect(stops()).toEqual([article(20)]);
	});

	it("a quote leading to another message gives it the turn", async () => {
		const original = event(3, "speech", "p2");
		const answer = makeEvent({
			seq: 4,
			type: "action",
			seatId: "p2",
			body: "mensagem 4",
			createdAt: T0 + 4000,
			answers: original,
		});
		const { user } = open([original, answer, event(5, "speech", "p2")]);
		await user.click(screen.getByRole("button", { name: /Ir para a mensagem$/ }));
		expect(stops()).toEqual([article(3)]);
	});

	it("one Shift+Tab from the composer reaches the last message, and Enter answers it", async () => {
		const { user } = open();
		const first = [...document.body.querySelectorAll<HTMLElement>("button, textarea")].find(
			(element) =>
				!log().contains(element) &&
				log().compareDocumentPosition(element) === Node.DOCUMENT_POSITION_FOLLOWING &&
				element.tabIndex === 0,
		)!;
		focus(first);
		await user.tab({ shift: true });
		expect(article(52).contains(document.activeElement)).toBe(true);
		while (document.activeElement !== reply(52)) await user.tab({ shift: true });
		await user.keyboard("{Enter}");
		expect(screen.getByRole("button", { name: "Cancelar resposta" })).toBeInTheDocument();
	});
});
