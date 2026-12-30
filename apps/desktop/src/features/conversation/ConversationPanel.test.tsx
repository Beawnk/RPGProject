import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FeedPage, Seat, TableEvent } from "@rpg/core";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FeedList } from "@/features/feed/FeedList";
import {
	ApiError,
	editMessage,
	getChapterPage,
	getConversationPage,
	markConversationRead,
} from "@/services/api";
import { makeStore, type AppStore } from "@/store/store";
import { connectionChanged } from "@/store/connectionSlice";
import {
	chaptersUpdated,
	conversationUnreadLabel,
	eventsReceived,
	snapshotLoaded,
	syncAdvanced,
} from "@/store/tableSlice";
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
import { fakeListLayout, ROW, VIEWPORT } from "@/test/listLayout";
import { describeMessageJumps } from "@/test/messageJumps";
import { stubWindowFocus } from "@/test/window";
import { ConversationPanel } from "./ConversationPanel";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return {
		...actual,
		editMessage: vi.fn(),
		getChapterPage: vi.fn(),
		getConversationPage: vi.fn(),
		markConversationRead: vi.fn(),
	};
});

/** The seq of each row drawn, every time it is drawn (the rows themselves are the real ones). */
const drawn = vi.hoisted(() => [] as number[]);
vi.mock("./ConversationItem", async (importOriginal) => {
	const { ConversationItem } = await importOriginal<typeof import("./ConversationItem")>();
	return {
		ConversationItem: (props: Parameters<typeof ConversationItem>[0]) => {
			drawn.push(props.event.seq);
			return <ConversationItem {...props} />;
		},
	};
});

const getConversationPageMock = vi.mocked(getConversationPage);
const markReadMock = vi.mocked(markConversationRead);
/** Page requests the test answers by hand, in the order they were made. */
let pages: { resolve: (page: FeedPage) => void; reject: (error: unknown) => void }[] = [];
beforeEach(() => {
	pages = [];
	markReadMock.mockReset();
	markReadMock.mockImplementation(async (_, seq) => ({ seq }));
	getConversationPageMock.mockReset();
	getConversationPageMock.mockImplementation(
		() => new Promise((resolve, reject) => pages.push({ resolve, reject })),
	);
});

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const EMPTY_TITLE = "Conversa da mesa";
const seats: Seat[] = [
	makeSeat(),
	makeSeat({ id: "p1", role: "player", displayName: "Ana", joinedAt: 2 }),
];

const T0 = Date.now();
const outside = (seq: number, type: EventInput["type"], seatId: string, body = "") =>
	makeEvent({ seq, type, seatId, body, createdAt: T0, chapterNumber: null });

const created = outside(1, "table.created", "gm");
const joined = outside(2, "member.joined", "p1");

function setup(events: TableEvent[] | null, withStory = false): AppStore {
	const store = makeStore();
	if (events) {
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
					seats: makeSeatList(seats),
					events,
				}),
			),
		);
	}
	render(
		<Provider store={store}>
			<TooltipProvider>
				{withStory && <FeedList onOpenChapter={() => {}} />}
				<ConversationPanel tableId={TABLE_ID} shown />
			</TooltipProvider>
		</Provider>,
	);
	return store;
}

const conversation = () => screen.getByRole("log", { name: "Conversa da mesa" });

describe("ConversationPanel (FEED-03, UI-SPEC Conversa)", () => {
	it("shows two skeletons while the table opens, and no empty state", () => {
		setup(null);
		expect(screen.getByTestId("conversation-skeleton").children).toHaveLength(2);
		expect(screen.queryByRole("heading", { name: EMPTY_TITLE })).toBeNull();
	});

	it("empty: who created the table, then what goes here", () => {
		setup([created]);
		expect(conversation()).toHaveAttribute("aria-live", "polite");
		expect(conversation()).toHaveTextContent("Bea criou a mesa.");
		expect(screen.getByRole("heading", { name: EMPTY_TITLE })).toBeInTheDocument();
		expect(screen.getByText(/^Aqui é a conversa fora da história/)).toBeInTheDocument();
	});

	it("somebody joining is not a conversation yet: the empty state stays (D-34)", () => {
		setup([created, joined]);
		expect(conversation()).toHaveTextContent("Ana entrou na mesa.");
		expect(screen.getByRole("heading", { name: EMPTY_TITLE })).toBeInTheDocument();
	});

	it("a seat that came back on another device is told to everybody (Phase 2 D-34)", () => {
		setup([created, joined, outside(3, "seat.recovered", "p1")]);
		const line = screen.getByText(/voltou à mesa em outro aparelho\./);
		expect(line).toHaveTextContent("Ana voltou à mesa em outro aparelho.");
		expect(line.querySelector("bdi")).toHaveTextContent(/^Ana$/);
	});

	it("a message shows author, time and text at 14px, with no avatar or type label", () => {
		setup([created, outside(3, "ooc", "p1", "Que horas\nhoje?")]);
		expect(screen.queryByRole("heading", { name: EMPTY_TITLE })).toBeNull();
		const article = screen.getByRole("article");
		expect(within(article).getByText("Ana")).toHaveClass("font-semibold");
		expect(article.querySelector("time")).not.toBeNull();
		expect(article.querySelector("p")).toHaveClass(
			"text-sm",
			"whitespace-pre-wrap",
			"wrap-anywhere",
		);
		expect(article.querySelector("p")?.textContent).toBe("Que horas\nhoje?");
		expect(article.querySelector('[data-slot="avatar"]')).toBeNull();
		// The icons of the header are the message's actions, never a type.
		expect(article.querySelector("svg:not([data-message-action] svg)")).toBeNull();
	});

	it("shows user text literally, never as HTML (T-02-03-02)", () => {
		setup([outside(3, "ooc", "p1", "<img src=x onerror=alert(1)>")]);
		expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
		expect(conversation().querySelector("img")).toBeNull();
	});

	it("isolates every name in a bdi: system lines and message headers (IN-01)", () => {
		setup([created, joined, outside(3, "ooc", "p1", "oi")]);
		const names = [...conversation().querySelectorAll("bdi")].map((node) => node.textContent);
		expect(names).toEqual(["Bea", "Ana", "Ana"]);
	});

	it("has day dividers and no session line, even when older messages exist", () => {
		setup([created, outside(3, "ooc", "p1", "oi")]);
		expect(screen.getByText("Hoje")).toBeInTheDocument();
		expect(screen.queryByText(/^Sessão/)).toBeNull();
	});

	it("does not claim to be empty when only older messages are left out of the window", () => {
		const store = makeStore();
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
					chapters: makeChapterList([], 0),
					conversation: makePage([joined], { hasMoreBefore: true }),
				}),
			),
		);
		render(
			<Provider store={store}>
				<TooltipProvider>
					<ConversationPanel tableId={TABLE_ID} shown />
				</TooltipProvider>
			</Provider>,
		);
		expect(screen.queryByRole("heading", { name: EMPTY_TITLE })).toBeNull();
	});
});

describe("older messages of the Conversa (UI-SPEC Paginação)", () => {
	const messages = (from: number, to: number) =>
		Array.from({ length: to - from + 1 }, (_, i) =>
			outside(from + i, "ooc", "p1", `conversa ${from + i}`),
		);
	let layout: ReturnType<typeof fakeListLayout>;
	beforeEach(() => {
		layout = fakeListLayout();
	});
	afterEach(() => layout.restore());

	function setupLong(events = messages(101, 150)) {
		const store = makeStore();
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
					seats: makeSeatList(seats),
					chapters: makeChapterList([], 0),
					headSeq: 150,
					conversation: makePage(events, { hasMoreBefore: true }),
				}),
			),
		);
		render(
			<Provider store={store}>
				<TooltipProvider>
					<ConversationPanel tableId={TABLE_ID} shown />
				</TooltipProvider>
			</Provider>,
		);
	}
	const scrollTo = (top: number) => {
		conversation().scrollTop = top;
		fireEvent.scroll(conversation());
	};
	const offsetOf = (seq: number) =>
		screen.getByText(`conversa ${seq}`).closest("[data-feed-row]")!.getBoundingClientRect().top;
	const answer = (page: FeedPage) => act(async () => pages.at(-1)!.resolve(page));

	it("opens at the end; asks within 200px of the top and keeps the line being read", async () => {
		setupLong();
		expect(conversation().scrollTop).toBe(51 * ROW - VIEWPORT);
		expect(conversation()).toHaveClass("[overflow-anchor:none]");
		scrollTo(201);
		expect(getConversationPageMock).not.toHaveBeenCalled();
		scrollTo(200);
		expect(getConversationPageMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 101);
		expect(screen.getByTestId("page-skeleton")).toHaveTextContent(
			"Carregando mensagens anteriores…",
		);
		expect(offsetOf(102)).toBe(0);
		await answer(makePage(messages(51, 100), { hasMoreBefore: true, hasMoreAfter: true }));
		expect(offsetOf(102)).toBe(0);
		expect(screen.getByText("conversa 51")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Novas mensagens" })).toBeNull();
	});

	it("the beginning is 'Bea criou a mesa.', and nothing more is asked for", async () => {
		setupLong();
		scrollTo(0);
		await answer(makePage([created, joined], { hasMoreAfter: true }));
		const [first] = conversation().querySelectorAll("[data-feed-row]");
		expect(first).toHaveTextContent("Bea criou a mesa.");
		scrollTo(0);
		expect(getConversationPageMock).toHaveBeenCalledTimes(1);
	});

	it("a failure is told in place and waits for 'Tentar de novo'", async () => {
		setupLong();
		scrollTo(100);
		await act(async () => pages.at(-1)!.reject(new ApiError("network")));
		expect(
			screen.getByText("Não foi possível carregar as mensagens anteriores."),
		).toBeInTheDocument();
		scrollTo(0);
		expect(getConversationPageMock).toHaveBeenCalledTimes(1);
		await userEvent.setup().click(screen.getByRole("button", { name: "Tentar de novo" }));
		expect(getConversationPageMock).toHaveBeenCalledTimes(2);
		expect(conversation()).toHaveFocus();
		await answer(makePage([created], { hasMoreAfter: true }));
		expect(conversation()).toHaveTextContent("Bea criou a mesa.");
		expect(screen.getByText("conversa 150")).toBeInTheDocument();
	});

	it("shorter than the screen, it asks for more by itself", async () => {
		setupLong([joined]);
		expect(getConversationPageMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 2);
		await answer(makePage([created], { hasMoreAfter: true }));
		expect(getConversationPageMock).toHaveBeenCalledTimes(1);
		expect(screen.getByRole("heading", { name: EMPTY_TITLE })).toBeInTheDocument();
	});
});

describe("'Ir para o fim' in the Conversa (UI-SPEC Botão flutuante da lista)", () => {
	const ROWS = 21;
	const END_OF_LIST = ROWS * ROW - VIEWPORT;
	const talk = Array.from({ length: ROWS - 1 }, (_, i) => outside(i + 1, "ooc", "p1", `m${i + 1}`));
	const button = (name: string) => screen.queryByRole("button", { name });
	const scrollTo = (top: number) => {
		conversation().scrollTop = top;
		fireEvent.scroll(conversation());
	};
	let layout: ReturnType<typeof fakeListLayout>;
	beforeEach(() => {
		layout = fakeListLayout();
	});
	afterEach(() => layout.restore());

	it("shows above one height from the end, and one click goes back to the last message", async () => {
		setup(talk);
		expect(conversation().scrollTop).toBe(END_OF_LIST);
		scrollTo(END_OF_LIST - VIEWPORT);
		expect(button("Ir para o fim")).toBeNull();
		scrollTo(END_OF_LIST - VIEWPORT - 1);
		await userEvent.setup().click(button("Ir para o fim")!);
		expect(layout.scrollToCalls).toEqual([{ top: ROWS * ROW, behavior: "smooth" }]);
		expect(button("Ir para o fim")).toBeNull();
		expect(conversation()).toHaveFocus();
		// Its end is always loaded: nothing is asked of the server.
		expect(getConversationPageMock).not.toHaveBeenCalled();
	});

	it("the scroll draws no message again, and a new one draws only itself", async () => {
		const store = setup(talk);
		drawn.length = 0;
		scrollTo(END_OF_LIST - 81);
		scrollTo(0);
		await userEvent.setup().click(button("Ir para o fim")!);
		scrollTo(END_OF_LIST);
		expect(drawn).toEqual([]);
		act(() => {
			const events = [outside(30, "ooc", "p1", "Alguém aí?")];
			store.dispatch(eventsReceived({ tableId: TABLE_ID, events }));
		});
		expect(new Set(drawn)).toEqual(new Set([30]));
	});

	it("a message of somebody else turns it into 'Novas mensagens'", async () => {
		const store = setup(talk);
		scrollTo(0);
		expect(button("Ir para o fim")).toBeInTheDocument();
		act(() => {
			const events = [outside(30, "ooc", "p1", "Alguém aí?")];
			store.dispatch(eventsReceived({ tableId: TABLE_ID, events }));
		});
		expect(button("Ir para o fim")).toBeNull();
		await userEvent.setup().click(button("Novas mensagens")!);
		expect(layout.scrollToCalls).toEqual([{ top: (ROWS + 1) * ROW, behavior: "smooth" }]);
		expect(conversation()).toHaveFocus();
	});
});

describe("answers in the Conversa (FEED-11)", () => {
	const theirs = outside(4, "ooc", "p1", "Que horas?");
	const answer = (seq: number, body: string, answers: TableEvent) =>
		makeEvent({ seq, type: "ooc", body, createdAt: T0, answers });

	it("the quote comes between the header and the text, in a public answer", () => {
		setup([theirs, answer(5, "Às oito.", theirs)]);
		const [, second] = screen.getAllByRole("article");
		const citation = second!.querySelector("header")!.nextElementSibling!;
		expect(citation.querySelector("button")).toHaveAccessibleName(
			"Em resposta a Ana: Que horas?. Ir para a mensagem",
		);
		expect(citation).toHaveTextContent(/^AnaQue horas\?$/);
		expect(citation.nextElementSibling).toHaveTextContent("Às oito.");
	});

	it("'Responder' is on every message, with a closed session too, and on no line of the table", () => {
		const store = setup([created, joined, theirs, outside(5, "ooc", "gm", "Já volto.")]);
		act(() => {
			const chapters = makeChapterList([makeChapter({ closedAt: 5 })], 2);
			store.dispatch(chaptersUpdated({ tableId: TABLE_ID, chapters }));
		});
		const names = screen
			.getAllByRole("button", { name: /^Responder/ })
			.map((button) => button.getAttribute("aria-label"));
		expect(names).toEqual(["Responder a Ana", "Responder à sua mensagem"]);
	});

	it("shows its band in the Conversa's composer, above 'Para:', and puts the focus there", async () => {
		const store = setup([theirs]);
		act(() => void store.dispatch(connectionChanged("open")));
		await userEvent.setup().click(screen.getByRole("button", { name: "Responder a Ana" }));
		const band = screen.getByRole("button", { name: "Cancelar resposta" }).parentElement!;
		expect(band).toHaveTextContent(/^Respondendo a Ana ?Que horas\?$/);
		expect(band.nextElementSibling).toHaveTextContent(/^Para: Todos$/);
		expect(screen.getByRole("textbox", { name: "Mensagem na Conversa" })).toHaveFocus();
	});
});

describeMessageJumps({
	channel: "conversation",
	ask: getConversationPageMock,
	children: <ConversationPanel tableId={TABLE_ID} shown />,
});

describe("a search in the Conversa beside one in the story (FEED-11)", () => {
	let layout: ReturnType<typeof fakeListLayout>;
	beforeEach(() => {
		layout = fakeListLayout();
	});
	afterEach(() => layout.restore());

	it("each list has its own, and neither ends nor moves the other", async () => {
		const told = Array.from({ length: 12 }, (_, i) =>
			makeEvent({ seq: 101 + i, type: "speech", body: `história ${101 + i}`, createdAt: T0 }),
		);
		const oldTold = makeEvent({ seq: 60, type: "speech", body: "história 60", createdAt: T0 });
		const oldTalk = outside(50, "ooc", "p1", "conversa 50");
		const story = [...told, makeEvent({ seq: 120, body: "Sim.", createdAt: T0, answers: oldTold })];
		const talk = [
			...Array.from({ length: 12 }, (_, i) => outside(131 + i, "ooc", "p1", `m${i}`)),
			makeEvent({ seq: 150, type: "ooc", body: "Pode.", createdAt: T0, answers: oldTalk }),
		];
		let answerStory: (page: FeedPage) => void = () => {};
		vi.mocked(getChapterPage).mockReturnValue(new Promise((resolve) => (answerStory = resolve)));
		const store = makeStore();
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
					seats: makeSeatList(seats),
					headSeq: 150,
					story: { chapterNumber: 1, page: makePage(story, { hasMoreBefore: true }) },
					conversation: makePage(talk, { hasMoreBefore: true }),
				}),
			),
		);
		render(
			<Provider store={store}>
				<TooltipProvider>
					<FeedList onOpenChapter={() => {}} />
					<ConversationPanel tableId={TABLE_ID} shown />
				</TooltipProvider>
			</Provider>,
		);
		const feed = screen.getByRole("log", { name: "Mensagens da mesa" });
		const quote = (list: HTMLElement) => within(list).getByRole("button", { name: /^Em resposta/ });
		fireEvent.click(quote(feed));
		fireEvent.click(quote(conversation()));
		expect(quote(feed)).toHaveAttribute("aria-busy", "true");
		expect(quote(conversation())).toHaveAttribute("aria-busy", "true");

		const older = (event: TableEvent, before: number) =>
			makePage([outside(before, "ooc", "p1", "antes"), event], { hasMoreAfter: true });
		await act(async () => pages.at(-1)!.resolve(older(oldTalk, 49)));
		expect(conversation().querySelector('[data-feed-row="event-50"]')).toHaveFocus();
		expect(quote(feed)).toHaveAttribute("aria-busy", "true");
		// The reader of the Conversa scrolls: the search of the story goes on.
		conversation().scrollTop = 500;
		fireEvent.scroll(conversation());
		expect(quote(feed)).toHaveAttribute("aria-busy", "true");
		await act(async () => answerStory(makePage([oldTold], { hasMoreAfter: true })));
		expect(feed.querySelector('[data-feed-row="event-60"]')).toHaveFocus();
		expect(conversation().scrollTop).toBe(500);
	});
});

describe("edits in the Conversa (FEED-05, UI-SPEC Edição)", () => {
	const mine = outside(3, "ooc", "gm", "Qe horas?");
	const theirs = outside(4, "ooc", "p1", "Às oito.");
	const pencils = () => within(conversation()).getAllByRole("button", { name: "Editar mensagem" });
	const box = () => screen.getByRole("textbox", { name: "Texto da mensagem" });

	it("the mark for everybody, the pencil only on my message and never on the table's lines", () => {
		setup([created, joined, mine, theirs, makeEdit(5, theirs, "Às nove.")]);
		expect(pencils()).toHaveLength(1);
		const [first, second] = screen.getAllByRole("article");
		expect(within(first!).queryByText("editada")).toBeNull();
		expect(second).toHaveTextContent("Às nove.");
		const names = within(second!).getAllByRole("button");
		expect(names.map((button) => button.getAttribute("aria-label"))).toEqual([
			"Mensagem editada. Ver versões",
			"Responder a Ana",
			"Copiar texto",
		]);
		expect(second!.querySelector("header")).toHaveTextContent(/·\s*editada$/);
	});

	it("is edited in its place with the text at 14/20, with a closed session too (D-08)", async () => {
		const user = userEvent.setup();
		const store = setup([created, mine, theirs]);
		act(() => {
			store.dispatch(connectionChanged("open"));
			const chapters = makeChapterList([makeChapter({ closedAt: 5 })], 2);
			store.dispatch(chaptersUpdated({ tableId: TABLE_ID, chapters }));
		});
		await user.click(pencils()[0]!);
		expect(box()).toHaveFocus();
		expect(box()).toHaveClass("text-sm", "leading-5", "md:text-sm");
		expect(box()).toHaveClass("max-h-[calc(12*1.25rem+1.375rem+2px)]");

		const edit = makeEdit(5, mine, "Que horas?");
		vi.mocked(editMessage).mockResolvedValue({ event: edit });
		await user.clear(box());
		await user.type(box(), "Que horas?{Enter}");
		expect(await screen.findByText("Que horas?")).toHaveClass("text-sm");
		expect(editMessage).toHaveBeenCalledWith(TABLE_ID, 3, {
			texts: ["Que horas?"],
			clientCmdId: expect.any(String) as string,
		});
		expect(pencils()[0]).toHaveFocus();
	});

	it("a whisper of the Conversa keeps its outline while it is edited", async () => {
		setup([created, { ...mine, audience: { kind: "whisper", to: ["p1"] } }]);
		await userEvent.setup().click(pencils()[0]!);
		expect(box().closest("article")).toHaveClass("border-dashed", "p-2");
	});
});

describe("the two channels never mix (FEED-03, D-34)", () => {
	it("a live Conversa message shows only in the Conversa, a story one only in the story", () => {
		const store = setup([created, joined], true);
		act(() => {
			store.dispatch(
				eventsReceived({
					tableId: TABLE_ID,
					events: [
						outside(3, "ooc", "p1", "fora da história"),
						makeEvent({ seq: 4, type: "narration", body: "dentro da história", createdAt: T0 }),
					],
				}),
			);
		});
		const story = screen.getByRole("log", { name: "Mensagens da mesa" });
		expect(story).toHaveTextContent("dentro da história");
		expect(story).not.toHaveTextContent("fora da história");
		expect(story).not.toHaveTextContent("Ana entrou na mesa.");
		expect(story).not.toHaveTextContent("Bea criou a mesa.");
		expect(conversation()).toHaveTextContent("fora da história");
		expect(conversation()).not.toHaveTextContent("dentro da história");
	});
});

describe("when the Conversa counts as read (FEED-03, UI-SPEC Não lidas)", () => {
	let layout: ReturnType<typeof fakeListLayout>;
	beforeEach(() => {
		layout = fakeListLayout();
		vi.useFakeTimers();
		stubWindowFocus(true);
	});
	afterEach(() => {
		layout.restore();
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	/** Ten messages already read: a list longer than the screen, open at its end. */
	const HEAD = 10;
	function open(shown = true) {
		const store = makeStore();
		const events = Array.from({ length: HEAD }, (_, i) => outside(i + 1, "ooc", "p1", `m${i + 1}`));
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
					seats: makeSeatList(seats),
					events,
					conversationCursor: HEAD,
				}),
			),
		);
		const panel = (isShown: boolean) => (
			<Provider store={store}>
				<TooltipProvider>
					<ConversationPanel tableId={TABLE_ID} shown={isShown} />
				</TooltipProvider>
			</Provider>
		);
		const { rerender, unmount } = render(panel(shown));
		return {
			store,
			unmount,
			show: (isShown: boolean) => rerender(panel(isShown)),
			unread: () => conversationUnreadLabel(store.getState().table),
			arrive: (...seqs: number[]) =>
				act(() => {
					const events = seqs.map((seq) => outside(seq, "ooc", "p1", `m${seq}`));
					store.dispatch(eventsReceived({ tableId: TABLE_ID, events }));
					store.dispatch(syncAdvanced({ tableId: TABLE_ID, through: seqs.at(-1)! }));
				}),
		};
	}
	const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
	const focus = (...args: Parameters<typeof stubWindowFocus>) =>
		act(() => stubWindowFocus(...args));
	const scrollTo = (top: number) => {
		conversation().scrollTop = top;
		fireEvent.scroll(conversation());
	};

	it("five messages in two seconds make one request, 2 s after the last, with the highest seq", async () => {
		const { arrive, unread } = open();
		for (const seq of [11, 12, 13, 14, 15]) {
			arrive(seq);
			// On the screen each one is read at once; only the server waits.
			expect(unread()).toBeNull();
			await wait(400);
		}
		await wait(1599);
		expect(markReadMock).not.toHaveBeenCalled();
		await wait(1);
		expect(markReadMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 15);
		await wait(10_000);
		expect(markReadMock).toHaveBeenCalledTimes(1);
	});

	it.each<[string, Parameters<typeof stubWindowFocus>]>([
		["without focus", [false]],
		["hidden", [false, "hidden"]],
		["hidden, though it still says it has the focus", [true, "hidden"]],
	])("window %s: nothing is read until it is back, then one request", async (_, away) => {
		const { arrive, unread } = open();
		focus(...away);
		arrive(11);
		arrive(12, 13);
		await wait(10_000);
		expect(unread()).toBe("3");
		expect(markReadMock).not.toHaveBeenCalled();
		focus(true);
		expect(unread()).toBeNull();
		await wait(2000);
		expect(markReadMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 13);
	});

	it("200px above the end nothing is read; back at the end it is", async () => {
		const { arrive, unread } = open();
		scrollTo(HEAD * ROW - VIEWPORT - 200);
		arrive(11);
		await wait(10_000);
		expect(unread()).toBe("1");
		expect(screen.getByRole("button", { name: "Novas mensagens" })).toBeInTheDocument();
		expect(markReadMock).not.toHaveBeenCalled();
		scrollTo(12 * ROW);
		expect(unread()).toBeNull();
		await wait(2000);
		expect(markReadMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 11);
	});

	it("mounted but not shown (a Sheet that is closing) nothing is read", async () => {
		const { arrive, unread, show } = open(false);
		arrive(11);
		await wait(10_000);
		expect(unread()).toBe("1");
		expect(markReadMock).not.toHaveBeenCalled();
		show(true);
		expect(unread()).toBeNull();
		await wait(2000);
		expect(markReadMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 11);
	});

	it("leaving sends what was waiting, once; with nothing waiting it sends nothing", async () => {
		const { arrive, unmount } = open();
		arrive(11, 12);
		await wait(500);
		expect(markReadMock).not.toHaveBeenCalled();
		unmount();
		expect(markReadMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 12);
		await wait(10_000);
		expect(markReadMock).toHaveBeenCalledTimes(1);
		open().unmount();
		expect(markReadMock).toHaveBeenCalledTimes(1);
	});

	it("a failed request changes nothing on the screen, and the next read sends the newer seq", async () => {
		const { arrive, unread } = open();
		markReadMock.mockRejectedValueOnce(new ApiError("network"));
		arrive(11);
		await wait(2000);
		expect(markReadMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 11);
		expect(unread()).toBeNull();
		expect(screen.queryByRole("alert")).toBeNull();
		await wait(10_000);
		expect(markReadMock).toHaveBeenCalledTimes(1);
		arrive(12);
		await wait(2000);
		expect(markReadMock).toHaveBeenLastCalledWith(TABLE_ID, 12);
	});

	it("a failed request goes again 30 s later, until the server has it", async () => {
		const { arrive } = open();
		markReadMock.mockRejectedValue(new ApiError("network"));
		arrive(11);
		await wait(2000);
		await wait(30_000);
		expect(markReadMock).toHaveBeenCalledTimes(2);
		markReadMock.mockImplementation(async (_, seq) => ({ seq }));
		await wait(30_000);
		expect(markReadMock).toHaveBeenCalledTimes(3);
		expect(markReadMock).toHaveBeenLastCalledWith(TABLE_ID, 11);
		await wait(120_000);
		expect(markReadMock).toHaveBeenCalledTimes(3);
	});

	it("a table that refuses this device for good is not asked again", async () => {
		const { arrive } = open();
		markReadMock.mockRejectedValue(new ApiError("seat_moved"));
		arrive(11);
		await wait(2000);
		await wait(120_000);
		expect(markReadMock).toHaveBeenCalledTimes(1);
	});

	it.each(["visibilitychange", "pagehide"])(
		"closing or hiding the app sends it at once (%s)",
		async (type) => {
			const { arrive } = open();
			arrive(11);
			await wait(500);
			if (type === "pagehide") act(() => void window.dispatchEvent(new Event(type)));
			else focus(false, "hidden");
			expect(markReadMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 11);
			await wait(10_000);
			expect(markReadMock).toHaveBeenCalledTimes(1);
		},
	);

	it("my own message asks for nothing", async () => {
		const { store } = open();
		act(() => {
			const events = [outside(11, "ooc", "gm", "minha")];
			store.dispatch(eventsReceived({ tableId: TABLE_ID, events }));
			store.dispatch(syncAdvanced({ tableId: TABLE_ID, through: 11 }));
		});
		await wait(10_000);
		expect(markReadMock).not.toHaveBeenCalled();
	});
});

describe("the message of the turn in the Conversa (Phase 2.1 UI-SPEC 'Teclado')", () => {
	/** The text of the messages of a list that hold a Tab stop. */
	const stops = (list: HTMLElement) => [
		...new Set(
			[...list.querySelectorAll<HTMLElement>("article *")]
				.filter((element) => element.tabIndex === 0)
				.map((element) => element.closest("article")!.querySelector("p:last-of-type")!.textContent),
		),
	];

	it("the Conversa and the story each have their own", async () => {
		const narration = (seq: number) =>
			makeEvent({ seq, seatId: "gm", body: `cena ${seq}`, createdAt: T0 });
		setup(
			[
				created,
				narration(2),
				narration(3),
				outside(4, "ooc", "p1", "um"),
				outside(5, "ooc", "p1", "dois"),
			],
			true,
		);
		const story = screen.getByRole("log", { name: "Mensagens da mesa" });
		expect(stops(conversation())).toEqual(["dois"]);
		expect(stops(story)).toEqual(["cena 3"]);
		const last = within(conversation()).getAllByRole("button", { name: "Responder a Ana" })[1]!;
		act(() => last.focus());
		await userEvent.keyboard("{ArrowUp}");
		expect(stops(conversation())).toEqual(["um"]);
		expect(stops(story)).toEqual(["cena 3"]);
	});
});
