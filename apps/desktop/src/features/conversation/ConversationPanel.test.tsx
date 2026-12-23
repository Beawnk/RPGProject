import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FeedPage, Seat, TableEvent } from "@rpg/core";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FeedList } from "@/features/feed/FeedList";
import { ApiError, editMessage, getConversationPage } from "@/services/api";
import { makeStore, type AppStore } from "@/store/store";
import { connectionChanged } from "@/store/connectionSlice";
import { chaptersUpdated, eventsReceived, snapshotLoaded } from "@/store/tableSlice";
import {
	makeChapter,
	makeChapterList,
	makeEdit,
	makeEvent,
	makePage,
	makeSeat,
	makeSeatList,
	makeSnapshot,
} from "@/test/fixtures";
import { fakeListLayout, ROW, VIEWPORT } from "@/test/listLayout";
import { ConversationPanel } from "./ConversationPanel";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, editMessage: vi.fn(), getConversationPage: vi.fn() };
});

const getConversationPageMock = vi.mocked(getConversationPage);
/** Page requests the test answers by hand, in the order they were made. */
let pages: { resolve: (page: FeedPage) => void; reject: (error: unknown) => void }[] = [];
beforeEach(() => {
	pages = [];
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
const outside = (seq: number, type: TableEvent["type"], seatId: string, body = "") =>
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
				<ConversationPanel tableId={TABLE_ID} />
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
		expect(article.querySelector("svg")).toBeNull();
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
					<ConversationPanel tableId={TABLE_ID} />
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
					<ConversationPanel tableId={TABLE_ID} />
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
		expect(within(second!).getByRole("button")).toHaveAccessibleName(
			"Mensagem editada. Ver versões",
		);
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
			text: "Que horas?",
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
