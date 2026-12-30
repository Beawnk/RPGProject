import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PostedMessage, Seat, TableEvent } from "@rpg/core";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FeedList } from "@/features/feed/FeedList";
import { ApiError, editMessage } from "@/services/api";
import { ConversationPanel } from "@/features/conversation/ConversationPanel";
import { HOLD_MS } from "@/features/feed/messageAction";
import { StoryTabs } from "@/features/feed/StoryTabs";
import { connectionChanged, connectionLost } from "@/store/connectionSlice";
import { makeStore } from "@/store/store";
import { chaptersUpdated, eventsReceived, snapshotLoaded } from "@/store/tableSlice";
import { fakeListLayout, ROW, VIEWPORT } from "@/test/listLayout";
import {
	makeChapter,
	makeChapterList,
	makeEdit,
	makeEvent,
	makeSeat,
	makeSeatList,
	makeSnapshot,
	type EventInput,
} from "@/test/fixtures";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, editMessage: vi.fn() };
});

const editMessageMock = vi.mocked(editMessage);
/** Saves the test answers by hand, in the order they were made. */
let saves: { resolve: (answer: PostedMessage) => void; reject: (error: unknown) => void }[] = [];
beforeEach(() => {
	saves = [];
	editMessageMock.mockReset();
	editMessageMock.mockImplementation(
		() => new Promise((resolve, reject) => saves.push({ resolve, reject })),
	);
});

const SAVE_ERROR = "Não foi possível salvar a edição.";
const seats: Seat[] = [
	makeSeat(),
	makeSeat({ id: "ana", role: "player", displayName: "Ana", joinedAt: 2 }),
	makeSeat({ id: "bia", role: "player", displayName: "Bia", joinedAt: 3 }),
];
const NOW = Date.now();
const said = (seq: number, body: string, overrides: EventInput = {}) =>
	makeEvent({ seq, type: "action", seatId: "ana", body, createdAt: NOW, ...overrides });

const mine = said(3, "Abro a prota.");
const other = said(4, "Espero.", { seatId: "bia" });

/** The screen of Ana (or of `mySeatId`), connected, with the session and the Conversa on it. */
function setup(events: TableEvent[] = [mine, other], mySeatId = "ana") {
	const store = makeStore();
	store.dispatch(connectionChanged("open"));
	store.dispatch(snapshotLoaded(makeSnapshot({ mySeatId, seats: makeSeatList(seats), events })));
	const tableId = store.getState().table.tableId!;
	render(
		<Provider store={store}>
			<TooltipProvider>
				<StoryTabs tableId={tableId}>
					{(view) => <FeedList key={view.view} onOpenChapter={() => {}} {...view} />}
				</StoryTabs>
				<ConversationPanel tableId={tableId} shown />
			</TooltipProvider>
		</Provider>,
	);
	const receive = (...received: TableEvent[]) =>
		act(() => {
			store.dispatch(eventsReceived({ tableId, events: received }));
		});
	/** The list the room pushes when the session closes (`closedAt`) or reopens (null). */
	const pushSession = (revision: number, closedAt: number | null) =>
		act(() => {
			const chapters = makeChapterList([makeChapter({ closedAt })], revision);
			store.dispatch(chaptersUpdated({ tableId, chapters }));
		});
	return { store, tableId, receive, pushSession, user: userEvent.setup() };
}

const box = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Texto da mensagem" });
const noBox = () => expect(screen.queryByRole("textbox", { name: "Texto da mensagem" })).toBeNull();
const button = (name: string) => screen.getByRole("button", { name });
const pencils = () => screen.getAllByRole("button", { name: "Editar mensagem" });
const sentIds = () => editMessageMock.mock.calls.map(([, , body]) => body.clientCmdId);

describe("editing a message in its place (FEED-05, UI-SPEC Edição no lugar)", () => {
	it("the text becomes a box with the same size, focused, with the cursor at the end", async () => {
		const { user } = setup();
		expect(pencils()).toHaveLength(1);
		await user.click(pencils()[0]!);
		expect(box()).toHaveValue("Abro a prota.");
		expect(box()).toHaveClass("text-base", "leading-6");
		expect(box()).toHaveFocus();
		expect(box().selectionStart).toBe("Abro a prota.".length);
		// The header of the message stays; only its text gave way to the box.
		const article = box().closest("article")!;
		expect(within(article).getByText("ação")).toBeInTheDocument();
		expect(within(article).queryByText("Abro a prota.", { selector: "p" })).toBeNull();
	});

	it("saves: 'Salvando…', then the new text with the mark, and the box is gone", async () => {
		const { user, tableId } = setup();
		await user.click(pencils()[0]!);
		await user.clear(box());
		await user.type(box(), "Abro a porta.");
		await user.click(button("Salvar edição"));
		const saving = button("Salvando…");
		expect(saving).toBeDisabled();
		expect(saving.querySelector("svg.lucide-loader-circle")).not.toBeNull();
		expect(box()).toHaveAttribute("readonly");
		expect(button("Descartar edição")).toBeDisabled();
		expect(editMessageMock).toHaveBeenCalledExactlyOnceWith(tableId, 3, {
			texts: ["Abro a porta."],
			clientCmdId: expect.any(String) as string,
		});

		await act(async () => saves[0]!.resolve({ event: makeEdit(5, mine, "Abro a porta.") }));
		noBox();
		expect(screen.getByText("Abro a porta.")).toBeInTheDocument();
		expect(screen.queryByText("Abro a prota.")).toBeNull();
		expect(button("Mensagem editada. Ver versões")).toBeInTheDocument();
	});

	it("a failure keeps the text and 'Tentar novamente' sends the same id", async () => {
		const { user } = setup();
		await user.click(pencils()[0]!);
		await user.type(box(), "!");
		await user.click(button("Salvar edição"));
		await act(async () => saves[0]!.reject(new ApiError("network")));
		expect(screen.getByRole("alert").textContent).toBe(SAVE_ERROR);
		expect(box()).toHaveValue("Abro a prota.!");

		await user.click(button("Tentar novamente"));
		expect(screen.queryByRole("alert")).toBeNull();
		expect(box()).toHaveFocus();
		expect(sentIds()).toHaveLength(2);
		expect(new Set(sentIds()).size).toBe(1);
		await act(async () => saves[1]!.resolve({ event: makeEdit(5, mine, "Abro a prota.!") }));
		noBox();
	});

	it("'Descartar edição' goes back to the message as it was, and sends nothing", async () => {
		const { user } = setup();
		await user.click(pencils()[0]!);
		await user.type(box(), " Não.");
		await user.click(button("Descartar edição"));
		noBox();
		expect(screen.getByText("Abro a prota.")).toBeInTheDocument();
		expect(editMessageMock).not.toHaveBeenCalled();
	});

	it("what somebody else edits changes on my screen, with the mark and in its place", async () => {
		const { receive } = setup([other, mine]);
		receive(makeEdit(5, other, "Espero em <b>silêncio</b>."));
		const articles = screen.getAllByRole("article");
		expect(articles).toHaveLength(2);
		// A text node, never HTML (D-10).
		expect(articles[1]).toHaveTextContent("Espero em <b>silêncio</b>.");
		expect(within(articles[1]!).getByText("editada")).toBeInTheDocument();
		await waitFor(() => expect(screen.queryByText("Novas mensagens")).toBeNull());
	});
});

const EMPTY = "A mensagem não pode ficar vazia. Para desistir, use Descartar edição.";
const story = () => screen.getByRole("log", { name: "Mensagens da mesa" });
const conversation = () => screen.getByRole("log", { name: "Conversa da mesa" });
const save = () => button("Salvar edição");
const fill = (text: string) => fireEvent.change(box(), { target: { value: text } });
const pencilOf = (text: string) =>
	within(screen.getByText(text).closest("article")!).getByRole("button", {
		name: "Editar mensagem",
	});

describe("the keys of the box (UI-SPEC Edição no lugar)", () => {
	it("Enter saves and Shift+Enter breaks the line; the hint says how to leave", async () => {
		const { user } = setup();
		await user.click(pencils()[0]!);
		expect(screen.getByText("Enter salva · Esc descarta")).toBeInTheDocument();
		await user.type(box(), "{Shift>}{Enter}{/Shift}Devagar.");
		expect(box()).toHaveValue("Abro a prota.\nDevagar.");
		expect(editMessageMock).not.toHaveBeenCalled();
		await user.keyboard("{Enter}");
		expect(editMessageMock.mock.calls[0]?.[2].texts).toEqual(["Abro a prota.\nDevagar."]);
	});

	it("Esc discards without asking", async () => {
		const { user } = setup();
		await user.click(pencils()[0]!);
		await user.type(box(), " Não.{Escape}");
		noBox();
		expect(screen.getByText("Abro a prota.")).toBeInTheDocument();
		expect(editMessageMock).not.toHaveBeenCalled();
	});

	it("Enter and Esc of an IME composition neither save nor discard", async () => {
		const { user } = setup();
		await user.click(pencils()[0]!);
		fill("かな");
		fireEvent.keyDown(box(), { key: "Enter", isComposing: true });
		fireEvent.keyDown(box(), { key: "Escape", isComposing: true });
		expect(box()).toHaveValue("かな");
		expect(editMessageMock).not.toHaveBeenCalled();
	});

	it("Esc does not discard a save on its way", async () => {
		const { user } = setup();
		await user.click(pencils()[0]!);
		await user.type(box(), "!{Enter}{Escape}");
		expect(box()).toHaveValue("Abro a prota.!");
	});
});

describe("when 'Salvar edição' is off (UI-SPEC Edição no lugar)", () => {
	it("with the text the message already has, spaces around it included", async () => {
		const { user } = setup();
		await user.click(pencils()[0]!);
		expect(save()).toBeDisabled();
		fill("  Abro a prota.\n");
		expect(save()).toBeDisabled();
		fireEvent.keyDown(box(), { key: "Enter" });
		expect(editMessageMock).not.toHaveBeenCalled();
		fill("Abro a porta.");
		expect(save()).toBeEnabled();
	});

	it("with nothing to see in the box, and it says the way out", async () => {
		const { user } = setup();
		await user.click(pencils()[0]!);
		expect(screen.queryByText(EMPTY)).toBeNull();
		for (const empty of ["", "  ", "\u200B"]) {
			fill(empty);
			expect(save()).toBeDisabled();
			expect(screen.getByText(EMPTY)).toHaveClass("text-destructive");
			expect(box()).toHaveAccessibleDescription(expect.stringContaining(EMPTY) as string);
			expect(box()).toBeInvalid();
		}
		fill("Oi");
		expect(screen.queryByText(EMPTY)).toBeNull();
		expect(box()).not.toBeInvalid();
	});

	it("above the limit: 8,100 characters show '8.100 / 8.000 · 100 acima do limite' (backstop)", async () => {
		const { user } = setup();
		await user.click(pencils()[0]!);
		await user.clear(box());
		await user.paste("a".repeat(8100));
		expect(screen.getByText("8.100 / 8.000 · 100 acima do limite")).toBeInTheDocument();
		expect(save()).toBeDisabled();
		// The server counts a line break as one and the spaces around as none: so does the counter.
		fill(`  ${"a".repeat(7998)}\r\nb  `);
		expect(screen.getByText("8.000 / 8.000")).toBeInTheDocument();
		expect(save()).toBeEnabled();
	});

	it("without connection, only after the 3 s of grace, and the text stays", async () => {
		const { store, user } = setup();
		await user.click(pencils()[0]!);
		fill("Abro a porta.");
		act(() => void store.dispatch(connectionLost(Date.now())));
		expect(save()).toBeEnabled();
		act(() => {
			store.dispatch(connectionChanged("connecting"));
			store.dispatch(connectionLost(Date.now() - 10_000));
		});
		expect(save()).toBeDisabled();
		expect(screen.getByText("Sem conexão. Seu texto fica guardado aqui.")).toBeInTheDocument();
		fireEvent.keyDown(box(), { key: "Enter" });
		expect(editMessageMock).not.toHaveBeenCalled();
		expect(box()).toHaveValue("Abro a porta.");
		act(() => void store.dispatch(connectionChanged("open")));
		expect(save()).toBeEnabled();
	});
});

describe("retrying a save (UI-SPEC Edição no lugar)", () => {
	it("a new text after a failure gets a new id; the one that failed keeps its own", async () => {
		const { user } = setup();
		await user.click(pencils()[0]!);
		fill("Um.");
		await user.click(save());
		await act(async () => saves[0]!.reject(new ApiError("network")));
		fill("Dois.");
		expect(screen.queryByRole("alert")).toBeNull();
		fill("Um.");
		await user.click(save());
		await act(async () => saves[1]!.reject(new ApiError("network")));
		fill("Dois.");
		await user.click(save());
		const [first, second, third] = sentIds();
		expect(second).toBe(first);
		expect(third).not.toBe(first);
	});

	it("can be retried after the answer was lost and the edit arrived live", async () => {
		const { receive, user } = setup();
		await user.click(pencils()[0]!);
		fill("Abro a porta.");
		await user.click(save());
		const edit = makeEdit(5, mine, "Abro a porta.");
		receive(edit);
		await act(async () => saves[0]!.reject(new ApiError("network")));
		await user.click(button("Tentar novamente"));
		await act(async () => saves[1]!.resolve({ event: edit }));
		noBox();
		expect(sentIds()[1]).toBe(sentIds()[0]);
	});
});

describe("giving up on an edit whose answer was lost", () => {
	it("the original text can be saved over the edit that arrived", async () => {
		const { receive, user } = setup();
		await user.click(pencils()[0]!);
		const original = (box() as HTMLTextAreaElement).value;
		fill("Abro a janela.");
		await user.click(save());
		receive(makeEdit(5, mine, "Abro a janela."));
		await act(async () => saves[0]!.reject(new ApiError("network")));
		fill(original);
		expect(save()).toBeEnabled();
	});
});

describe("one edit at a time (UI-SPEC Edição no lugar)", () => {
	const second = said(5, "Entro devagar.");
	const talk = makeEvent({
		seq: 6,
		type: "ooc",
		seatId: "ana",
		body: "Já volto.",
		createdAt: NOW,
		chapterNumber: null,
	});

	it("'Editar' on another message closes an edit that changed nothing", async () => {
		const { user } = setup([mine, other, second]);
		await user.click(pencilOf("Abro a prota."));
		await user.click(pencilOf("Entro devagar."));
		expect(box()).toHaveValue("Entro devagar.");
		expect(box()).toHaveFocus();
		expect(screen.getByText("Abro a prota.")).toBeInTheDocument();
	});

	it("with a changed one, the focus goes back to the open box", async () => {
		const { user } = setup([mine, other, second, talk]);
		await user.click(pencilOf("Abro a prota."));
		await user.type(box(), "!");
		for (const text of ["Entro devagar.", "Já volto."]) {
			await user.click(pencilOf(text));
			expect(box()).toHaveValue("Abro a prota.!");
			expect(box()).toHaveFocus();
			expect(screen.getByText(text)).toBeInTheDocument();
		}
	});

	it("'Editar' on the message being edited goes back to its box, and keeps the text", async () => {
		const { user } = setup();
		await user.click(pencils()[0]!);
		await user.type(box(), "!");
		await user.click(pencils()[0]!);
		expect(box()).toHaveValue("Abro a prota.!");
		expect(box()).toHaveFocus();
	});
});

describe("the focus when the edit ends", () => {
	it("goes to the edit button of that message after saving", async () => {
		const { user } = setup([mine, other, said(5, "Entro devagar.")]);
		await user.click(pencilOf("Abro a prota."));
		await user.type(box(), "!{Enter}");
		await act(async () => saves[0]!.resolve({ event: makeEdit(6, mine, "Abro a prota.!") }));
		expect(pencilOf("Abro a prota.!")).toHaveFocus();
	});

	it("and after discarding, by the key or by the button", async () => {
		const { user } = setup();
		await user.click(pencils()[0]!);
		await user.keyboard("{Escape}");
		expect(pencils()[0]).toHaveFocus();
		await user.click(pencils()[0]!);
		await user.click(button("Descartar edição"));
		expect(pencils()[0]).toHaveFocus();
	});

	it("stays where the person went meanwhile", async () => {
		const { user } = setup();
		await user.click(pencils()[0]!);
		await user.type(box(), "!{Enter}");
		const composer = screen.getByRole("textbox", { name: "Mensagem na Conversa" });
		await user.click(composer);
		await act(async () => saves[0]!.resolve({ event: makeEdit(5, mine, "Abro a prota.!") }));
		noBox();
		expect(composer).toHaveFocus();
	});
});

describe("around the box", () => {
	it("a whisper keeps its outline and its sentence while it is edited", async () => {
		const secret = said(3, "pssiu", { audience: { kind: "whisper", to: ["bia"] } });
		const { user } = setup([secret]);
		await user.click(pencils()[0]!);
		const article = box().closest("article");
		expect(article).toHaveClass("border-dashed", "border-whisper-border");
		expect(article).toHaveTextContent("Seu sussurro para Bia");
	});

	it("the GM's tabs keep the edit: leaving and coming back loses nothing and takes no focus", async () => {
		const narration = makeEvent({ seq: 3, body: "Chove.", createdAt: NOW });
		const { user } = setup([narration], "gm");
		await user.click(pencils()[0]!);
		await user.type(box(), " Muito.");
		await user.click(screen.getByRole("tab", { name: "Sussurros" }));
		noBox();
		await user.keyboard("{ArrowLeft}");
		expect(box()).toHaveValue("Chove. Muito.");
		expect(screen.getByRole("tab", { name: "História" })).toHaveFocus();
	});

	it("an edit left behind in a place that is not on screen gives way to a new one", async () => {
		const narration = makeEvent({ seq: 3, body: "Chove.", createdAt: NOW });
		const talk = makeEvent({ ...narration, seq: 4, type: "ooc", body: "Oi", chapterNumber: null });
		const { user } = setup([narration, talk], "gm");
		await user.click(pencilOf("Chove."));
		await user.type(box(), " Muito.");
		await user.click(screen.getByRole("tab", { name: "Sussurros" }));
		await user.click(pencilOf("Oi"));
		expect(box()).toHaveValue("Oi");
		expect(box()).toHaveFocus();
	});
});

describe("an edit opened from the menu of a held message (Phase 2.1 D-12)", () => {
	const touch = { pointerType: "touch", clientX: 50, clientY: 50 };
	const article = () =>
		screen.getByText(/Abro a p/, { selector: "p, textarea" }).closest("article")!;

	async function openFromMenu() {
		const { user } = setup();
		vi.useFakeTimers();
		const held = article();
		fireEvent.pointerDown(held, touch);
		act(() => vi.advanceTimersByTime(HOLD_MS));
		fireEvent.pointerUp(held, touch);
		const item = screen.getByRole("menuitem", { name: "Editar mensagem" });
		fireEvent.pointerDown(item, touch);
		fireEvent.pointerUp(item, touch);
		fireEvent.click(item);
		act(() => vi.advanceTimersByTime(1));
		vi.useRealTimers();
		return { user, held };
	}
	afterEach(() => void vi.useRealTimers());

	it("the focus goes to the box, and returns to the message when it is discarded", async () => {
		const { user, held } = await openFromMenu();
		expect(box()).toHaveFocus();
		await user.keyboard("{Escape}");
		noBox();
		expect(held).toHaveFocus();
	});

	it("returns to the message after saving too", async () => {
		const { user, held } = await openFromMenu();
		await user.type(box(), "!{Enter}");
		await act(async () => saves[0]!.resolve({ event: makeEdit(5, mine, "Abro a prota.!") }));
		noBox();
		expect(held).toHaveFocus();
	});
});

describe("messages that arrive during an edit (UI-SPEC Rolagem)", () => {
	let layout: ReturnType<typeof fakeListLayout>;
	beforeEach(() => {
		layout = fakeListLayout();
	});
	afterEach(() => layout.restore());

	/** Twenty messages of Ana: more than a screen. */
	const many = Array.from({ length: 20 }, (_, i) => said(i + 1, `mensagem ${i + 1}`));

	it.each([
		{ where: "in the middle", at: (end: number) => end - 5 * ROW, message: "mensagem 14" },
		{ where: "at the end", at: (end: number) => end, message: "mensagem 20" },
	])("$where: the box stays, focused, and the position does not move", async (spot) => {
		const { receive, user } = setup(many);
		const top = spot.at(story().scrollHeight - VIEWPORT);
		story().scrollTop = top;
		fireEvent.scroll(story());
		await user.click(pencilOf(spot.message));
		await user.type(box(), "!");
		receive(said(21, "Cheguei.", { seatId: "bia" }));
		receive(said(22, "Voltei.", { seatId: "bia" }));
		expect(story().scrollTop).toBe(top);
		expect(box()).toHaveValue(`${spot.message}!`);
		expect(box()).toHaveFocus();
		await user.click(button("Novas mensagens"));
		expect(screen.queryByRole("button", { name: "Novas mensagens" })).toBeNull();
	});

	it("without an edit open there, the end is followed as always", async () => {
		const { receive, user } = setup(many);
		await user.click(pencilOf("mensagem 20"));
		await user.keyboard("{Escape}");
		receive(said(21, "Cheguei.", { seatId: "bia" }));
		expect(story().scrollTop).toBe(story().scrollHeight - VIEWPORT);
		expect(screen.queryByRole("button", { name: "Novas mensagens" })).toBeNull();
	});

	it("my own new message still takes me to the end", async () => {
		const { receive, user } = setup(many);
		await user.click(pencilOf("mensagem 20"));
		receive(said(21, "Corro."));
		expect(story().scrollTop).toBe(story().scrollHeight - VIEWPORT);
	});

	it("an edit that changes the height of a message above keeps the line being read in place", () => {
		const taller = (row: Element) => (row.textContent?.includes("bem maior") ? 3 * ROW : null);
		layout.restore();
		layout = fakeListLayout(VIEWPORT, taller);
		const { receive } = setup(many.map((event) => ({ ...event, seatId: "bia" })));
		story().scrollTop = 1000;
		fireEvent.scroll(story());
		receive(makeEdit(21, many[1]!, "um texto bem maior"));
		expect(story().scrollTop).toBe(1000 + 2 * ROW);
		// Below the line being read, nothing to make up for.
		receive(makeEdit(22, many[18]!, "outro bem maior"));
		expect(story().scrollTop).toBe(1000 + 2 * ROW);
		expect(screen.queryByRole("button", { name: "Novas mensagens" })).toBeNull();
	});

	it("an edit of somebody else moves nothing and is no news", () => {
		const { receive } = setup(many.map((event) => ({ ...event, seatId: "bia" })));
		story().scrollTop = 700;
		fireEvent.scroll(story());
		receive(makeEdit(21, many[8]!, "outro texto"));
		expect(screen.getByText("outro texto")).toBeInTheDocument();
		expect(story().scrollTop).toBe(700);
		expect(screen.queryByRole("button", { name: "Novas mensagens" })).toBeNull();
		expect(conversation()).toBeInTheDocument();
	});
});

const CLOSED = "A sessão foi encerrada e a mensagem não pode mais ser editada.";

/** The typed text is only there to be copied, with the reason and one way out. */
function expectReadOnly(text: string) {
	expect(box()).toHaveValue(text);
	expect(box()).toHaveAttribute("readonly");
	expect(box()).toHaveAccessibleDescription(CLOSED);
	expect(screen.getByRole("alert")).toHaveTextContent(CLOSED);
	expect(screen.getByText(CLOSED)).toHaveClass("text-muted-foreground");
	expect(button("Fechar edição")).toBeEnabled();
	for (const name of ["Salvar edição", "Descartar edição", "Tentar novamente"]) {
		expect(screen.queryByRole("button", { name })).toBeNull();
	}
}

describe("the session closes with an edit open (UI-SPEC Sessão encerrada não aceita edição)", () => {
	it("with a new text: it stays to be copied, says why, and 'Fechar edição' gives it up", async () => {
		const { pushSession, user } = setup();
		await user.click(pencils()[0]!);
		await user.type(box(), " Devagar.");
		pushSession(2, NOW);
		expectReadOnly("Abro a prota. Devagar.");
		expect(box()).toHaveFocus();
		await user.keyboard("x{Enter}");
		expect(box()).toHaveValue("Abro a prota. Devagar.");
		expect(editMessageMock).not.toHaveBeenCalled();

		await user.click(button("Fechar edição"));
		noBox();
		expect(screen.getByText("Abro a prota.")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Editar mensagem" })).toBeNull();
		expect(story()).toHaveFocus();
	});

	it.each(["Abro a prota.", "  Abro a prota.\n", ""])(
		"with nothing to copy (%j) the box just closes, and stays closed when the session reopens",
		async (text) => {
			const { pushSession, store, user } = setup();
			await user.click(pencils()[0]!);
			fill(text);
			pushSession(2, NOW);
			noBox();
			expect(screen.queryByText(CLOSED)).toBeNull();
			expect(screen.getByText("Abro a prota.")).toBeInTheDocument();
			expect(story()).toHaveFocus();
			expect(store.getState().composer.editing).toBeNull();
			pushSession(3, null);
			noBox();
			expect(pencils()).toHaveLength(1);
		},
	);

	it("takes no focus from where the person is", async () => {
		const { pushSession, user } = setup();
		await user.click(pencils()[0]!);
		const composer = screen.getByRole("textbox", { name: "Mensagem na Conversa" });
		await user.click(composer);
		pushSession(2, NOW);
		noBox();
		expect(composer).toHaveFocus();
	});

	it("reopened, the same text can be edited and saved again", async () => {
		const { pushSession, user } = setup();
		await user.click(pencils()[0]!);
		await user.type(box(), "!");
		pushSession(2, NOW);
		pushSession(3, null);
		expect(screen.queryByText(CLOSED)).toBeNull();
		expect(box()).not.toHaveAttribute("readonly");
		expect(pencils()).toHaveLength(1);
		await user.click(save());
		expect(editMessageMock.mock.calls[0]?.[2].texts).toEqual(["Abro a prota.!"]);
	});

	it("a save answered 409 ends the same, before the new list arrives and after it", async () => {
		const { pushSession, user } = setup();
		await user.click(pencils()[0]!);
		await user.type(box(), "!");
		await user.click(save());
		await act(async () => saves[0]!.reject(new ApiError("chapter_closed")));
		expectReadOnly("Abro a prota.!");
		pushSession(2, NOW);
		expectReadOnly("Abro a prota.!");

		// The refusal was about that closing: once reopened nothing of it is left, and the same text
		// goes with the same id.
		pushSession(3, null);
		expect(screen.queryByRole("alert")).toBeNull();
		await user.click(save());
		expect(sentIds()[1]).toBe(sentIds()[0]);
	});

	it("a save on its way when it closes waits for its answer: saved, the box goes away", async () => {
		const { pushSession, user } = setup();
		await user.click(pencils()[0]!);
		await user.type(box(), "!");
		await user.click(save());
		pushSession(2, NOW);
		expect(button("Salvando…")).toBeInTheDocument();
		expect(screen.queryByText(CLOSED)).toBeNull();
		await act(async () => saves[0]!.resolve({ event: makeEdit(5, mine, "Abro a prota.!") }));
		noBox();
		expect(screen.getByText("Abro a prota.!")).toBeInTheDocument();
	});

	it("the answer was lost but the edit arrived: there is nothing left to copy", async () => {
		const { pushSession, receive, user } = setup();
		await user.click(pencils()[0]!);
		await user.type(box(), "!");
		await user.click(save());
		receive(makeEdit(5, mine, "Abro a prota.!"));
		pushSession(2, NOW);
		await act(async () => saves[0]!.reject(new ApiError("network")));
		noBox();
		expect(screen.getByText("Abro a prota.!")).toBeInTheDocument();
	});

	it("an edit in the Conversa goes on: it has no session (D-08)", async () => {
		const talk = said(6, "Já volto.", { type: "ooc", chapterNumber: null });
		const { pushSession, user } = setup([mine, talk]);
		await user.click(pencilOf("Já volto."));
		await user.type(box(), "!");
		pushSession(2, NOW);
		expect(box()).not.toHaveAttribute("readonly");
		expect(save()).toBeEnabled();
	});
});

/** An action, a speech and an action of Ana, sent as one message (FEED-10). */
const THREE: TableEvent["blocks"] = [
	{ type: "action", text: "Encosto a mão na porta." },
	{ type: "speech", text: "Tem alguém aí?" },
	{ type: "action", text: "Sem resposta, empurro." },
];
const several = makeEvent({ seq: 3, seatId: "ana", blocks: THREE, createdAt: NOW });
const NAMES = [
	"Texto da ação, bloco 1 de 3",
	"Texto da fala, bloco 2 de 3",
	"Texto da ação, bloco 3 de 3",
];
const boxAt = (n: number) =>
	screen.getByRole<HTMLTextAreaElement>("textbox", { name: NAMES[n - 1] });
const group = () => screen.getByRole("group", { name: "Editar mensagem" });
const typeInto = (n: number, text: string) =>
	fireEvent.change(boxAt(n), { target: { value: text } });
/** The message as the room stores it after an edit of its three texts. */
const editOfSeveral = (seq: number, texts: string[]) =>
	makeEvent({
		...several,
		seq,
		type: "message.edited",
		blocks: several.blocks.map((block, i) => ({ ...block, text: texts[i]! })),
		targetSeq: several.seq,
	});

async function openSeveral() {
	const screenOfAna = setup([several, other]);
	await screenOfAna.user.click(pencils()[0]!);
	return screenOfAna;
}

describe("editing a message of several blocks (FEED-10, Phase 2.1 D-05)", () => {
	it("opens one box per block, in order, the focus at the end of the first", async () => {
		await openSeveral();
		expect(within(group()).getAllByRole("textbox")).toEqual([boxAt(1), boxAt(2), boxAt(3)]);
		expect([1, 2, 3].map((n) => boxAt(n).value)).toEqual(THREE.map((block) => block.text));
		expect(boxAt(1)).toHaveFocus();
		expect(boxAt(1).selectionStart).toBe(THREE[0]!.text.length);
	});

	it("says the type above each box, as text, and offers nothing that changes the blocks", async () => {
		await openSeveral();
		const words = within(group()).getAllByText(/^(ação|fala)$/);
		expect(words.map((word) => word.textContent)).toEqual(["ação", "fala", "ação"]);
		expect(words[0]).toHaveClass("text-sm", "font-medium", "text-feed-action");
		expect(words[1]).toHaveClass("text-feed-speech");
		expect(within(group()).queryAllByRole("button")).toEqual([]);
		// One counter, one hint and one pair of buttons for the whole message, at 36px.
		expect(screen.getAllByText("Enter salva · Esc descarta")).toHaveLength(1);
		for (const name of ["Descartar edição", "Salvar edição"]) {
			expect(button(name)).toHaveClass("h-9");
			expect(button(name)).not.toHaveClass("h-11");
		}
	});

	it("the boxes grow without a scroll of their own", async () => {
		await openSeveral();
		for (const n of [1, 2, 3]) {
			expect(boxAt(n)).not.toHaveClass("overflow-y-auto");
			expect(boxAt(n).className).not.toContain("max-h-");
		}
	});

	it("changing the second and pressing Enter saves the three texts, the others as they were", async () => {
		const { user, tableId } = await openSeveral();
		expect(save()).toBeDisabled();
		await user.clear(boxAt(2));
		await user.type(boxAt(2), "Quem está aí?");
		expect(save()).toBeEnabled();
		await user.keyboard("{Enter}");
		const texts = [THREE[0]!.text, "Quem está aí?", THREE[2]!.text];
		expect(editMessageMock).toHaveBeenCalledExactlyOnceWith(tableId, 3, {
			texts,
			clientCmdId: expect.any(String) as string,
		});
		for (const n of [1, 2, 3]) expect(boxAt(n)).toHaveAttribute("readonly");
		expect(button("Salvando…")).toBeDisabled();

		await act(async () => saves[0]!.resolve({ event: editOfSeveral(5, texts) }));
		expect(screen.queryByRole("group", { name: "Editar mensagem" })).toBeNull();
		const article = screen.getByText("Quem está aí?").closest("article")!;
		expect([...article.querySelectorAll("p")].map((block) => block.textContent)).toEqual(texts);
		expect(
			within(article).getByRole("button", { name: "Mensagem editada. Ver versões" }),
		).toBeInTheDocument();
		expect(pencils()[0]).toHaveFocus();
	});

	it("counts the whole message, not each box", async () => {
		await openSeveral();
		for (const n of [1, 2, 3]) typeInto(n, "a".repeat(2200));
		expect(screen.getByText("6.600 / 8.000")).toBeInTheDocument();
	});
});

const EMPTY_BLOCK = "Nenhum bloco pode ficar vazio. Para desistir, use Descartar edição.";
const textsSent = () => editMessageMock.mock.calls.map(([, , body]) => body.texts);
const allBoxes = () => [boxAt(1), boxAt(2), boxAt(3)];

describe("an edit of several blocks in its corner cases (Phase 2.1 UI-SPEC Edição)", () => {
	it("an empty block is invalid, turns 'Salvar edição' off and says why", async () => {
		await openSeveral();
		typeInto(1, "Outra coisa.");
		for (const nothing of ["", "  ", "\u200B"]) {
			typeInto(2, nothing);
			expect(save()).toBeDisabled();
			expect(screen.getByText(EMPTY_BLOCK)).toHaveClass("text-destructive");
			expect(boxAt(2)).toBeInvalid();
			expect(boxAt(2)).toHaveAccessibleDescription(EMPTY_BLOCK);
			expect(boxAt(1)).not.toBeInvalid();
			expect(boxAt(3)).not.toBeInvalid();
			expect(screen.queryByText(EMPTY)).toBeNull();
			fireEvent.keyDown(boxAt(1), { key: "Enter" });
		}
		expect(editMessageMock).not.toHaveBeenCalled();
		typeInto(2, "Oi");
		expect(screen.queryByText(EMPTY_BLOCK)).toBeNull();
		expect(boxAt(2)).not.toBeInvalid();
		expect(save()).toBeEnabled();
	});

	it("'Salvar edição' needs one block that says something else; spaces around do not count", async () => {
		await openSeveral();
		typeInto(3, `  ${THREE[2]!.text}\n`);
		expect(save()).toBeDisabled();
		typeInto(3, "Empurro com força.");
		expect(save()).toBeEnabled();
	});

	it("a sum above 8,000 marks every box and turns 'Salvar edição' off", async () => {
		await openSeveral();
		for (const n of [1, 2, 3]) typeInto(n, "a".repeat(2700));
		expect(screen.getByText("8.100 / 8.000 · 100 acima do limite")).toBeInTheDocument();
		for (const box of allBoxes()) expect(box).toBeInvalid();
		expect(save()).toBeDisabled();
		typeInto(3, "a".repeat(2600));
		for (const box of allBoxes()) expect(box).not.toBeInvalid();
		expect(save()).toBeEnabled();
	});

	it.each([1, 2, 3])(
		"box %i: Shift+Enter breaks the line and Enter saves the whole message",
		async (n) => {
			const { user } = await openSeveral();
			await user.type(boxAt(n), "{Shift>}{Enter}{/Shift}Devagar.");
			expect(editMessageMock).not.toHaveBeenCalled();
			await user.keyboard("{Enter}");
			const texts = THREE.map((block, i) => (i === n - 1 ? `${block.text}\nDevagar.` : block.text));
			expect(textsSent()).toEqual([texts]);
		},
	);

	it.each([1, 2, 3])("box %i: Esc discards everything without asking", async (n) => {
		const { user } = await openSeveral();
		typeInto(1, "Outra coisa.");
		await user.type(boxAt(n), " Não.{Escape}");
		expect(screen.queryByRole("group", { name: "Editar mensagem" })).toBeNull();
		expect(screen.queryByRole("alertdialog")).toBeNull();
		expect(screen.getByText(THREE[0]!.text)).toBeInTheDocument();
		expect(editMessageMock).not.toHaveBeenCalled();
	});

	it("Enter and Esc of an IME composition in a later box neither save nor discard", async () => {
		await openSeveral();
		typeInto(2, "かな");
		fireEvent.keyDown(boxAt(2), { key: "Enter", isComposing: true });
		fireEvent.keyDown(boxAt(2), { key: "Escape", isComposing: true });
		expect(boxAt(2)).toHaveValue("かな");
		expect(editMessageMock).not.toHaveBeenCalled();
	});

	it("the session closes with a changed edit: every box is only there to copy", async () => {
		const { pushSession, user } = await openSeveral();
		await user.type(boxAt(3), " Devagar.");
		pushSession(2, NOW);
		for (const box of allBoxes()) {
			expect(box).toHaveAttribute("readonly");
			expect(box).toHaveAccessibleDescription(CLOSED);
			expect(box).not.toBeInvalid();
		}
		expect(boxAt(3)).toHaveValue(`${THREE[2]!.text} Devagar.`);
		expect(screen.getByRole("alert")).toHaveTextContent(CLOSED);
		expect(screen.queryByRole("button", { name: "Salvar edição" })).toBeNull();
		expect(button("Fechar edição")).toHaveClass("h-9");
		await user.click(button("Fechar edição"));
		expect(screen.queryByRole("group", { name: "Editar mensagem" })).toBeNull();
	});

	it("the session closes with nothing changed: the edit closes by itself", async () => {
		const { pushSession, store } = await openSeveral();
		pushSession(2, NOW);
		expect(screen.queryByRole("group", { name: "Editar mensagem" })).toBeNull();
		expect(screen.queryByText(CLOSED)).toBeNull();
		expect(store.getState().composer.editing).toBeNull();
	});

	it("a failed save keeps the texts; trying again sends the same id, from the last box", async () => {
		const { user } = await openSeveral();
		typeInto(2, "Quem está aí?");
		await user.click(save());
		await act(async () => saves[0]!.reject(new ApiError("network")));
		expect(screen.getByRole("alert").textContent).toBe(SAVE_ERROR);
		expect(boxAt(2)).toHaveValue("Quem está aí?");

		await user.click(button("Tentar novamente"));
		expect(screen.queryByRole("alert")).toBeNull();
		expect(boxAt(3)).toHaveFocus();
		expect(sentIds()).toHaveLength(2);
		expect(sentIds()[1]).toBe(sentIds()[0]);
		expect(textsSent()[1]).toEqual(textsSent()[0]);
	});
});
