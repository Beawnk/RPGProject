import { act, render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Seat, Snapshot, TableEvent } from "@rpg/core";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getInvite } from "@/services/api";
import { makeStore, type AppStore } from "@/store/store";
import { eventsReceived, snapshotLoaded } from "@/store/tableSlice";
import { FeedList } from "./FeedList";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, getInvite: vi.fn() };
});

const getInviteMock = vi.mocked(getInvite);

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const NEW_MESSAGES = "Novas mensagens";
const seats: Seat[] = [
	{ id: "gm", role: "gm", kind: "human", displayName: "Bea", joinedAt: 1 },
	{ id: "p1", role: "player", kind: "human", displayName: "Ana", joinedAt: 2 },
];
// Start of the current local day, so the "Hoje" divider holds on whatever day the suite runs
// (a fixed date broke this test once the clock passed midnight).
const today = new Date();
const T0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();

function event(seq: number, type: TableEvent["type"], seatId: string): TableEvent {
	return { seq, type, seatId, body: `mensagem ${seq}`, createdAt: T0 + seq * 1000 };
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

function setup(mySeatId: "gm" | "p1", events: TableEvent[] = story): AppStore {
	const store = makeStore();
	const snapshot: Snapshot = {
		table: { id: TABLE_ID, name: "A Sala Escura", createdAt: T0 },
		mySeatId,
		seats,
		events,
	};
	store.dispatch(snapshotLoaded(snapshot));
	render(
		<Provider store={store}>
			<FeedList />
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

describe("FeedList empty states", () => {
	const systemOnly = [event(1, "table.created", "gm"), event(2, "member.joined", "p1")];

	it("GM: 'A mesa está pronta' with 'Convidar jogadores' opening the invite dialog", async () => {
		setup("gm", [event(1, "table.created", "gm")]);
		expect(screen.getByRole("heading", { name: "A mesa está pronta" })).toBeInTheDocument();
		expect(
			screen.getByText("Convide o grupo e escreva a primeira narração quando quiser começar."),
		).toBeInTheDocument();

		await userEvent.setup().click(screen.getByRole("button", { name: "Convidar jogadores" }));
		expect(await screen.findByRole("dialog", { name: "Convidar para a mesa" })).toBeInTheDocument();
		expect(getInviteMock).toHaveBeenCalledWith(TABLE_ID);
	});

	it("player: 'A história ainda não começou' below the joined line, no invite button", () => {
		setup("p1", systemOnly);
		const joined = screen.getByText("Ana entrou na mesa.");
		const heading = screen.getByRole("heading", { name: "A história ainda não começou" });
		expect(
			screen.getByText(
				"Quando o mestre narrar, a história aparece aqui. Você já pode escrever a apresentação da sua personagem.",
			),
		).toBeInTheDocument();
		expect(joined.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Convidar jogadores" })).toBeNull();
	});

	it("disappears once the story has a message", () => {
		setup("p1", story);
		expect(screen.queryByRole("heading", { name: "A história ainda não começou" })).toBeNull();
	});
});
