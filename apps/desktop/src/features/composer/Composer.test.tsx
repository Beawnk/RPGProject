import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Seat, Snapshot, TableEvent, TextBlockType } from "@rpg/core";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiError, getChapterPage, postMessage } from "@/services/api";
import { connectionChanged, type ConnectionStatus } from "@/store/connectionSlice";
import { makeStore, type AppStore } from "@/store/store";
import { chaptersUpdated, seatsUpdated, showChapter, snapshotLoaded } from "@/store/tableSlice";
import { Composer } from "./Composer";
import {
	makeChapter,
	makeChapterList,
	makeEvent,
	makePage,
	makeSeat,
	makeSeatList,
	makeSnapshot,
} from "@/test/fixtures";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, postMessage: vi.fn(), getChapterPage: vi.fn() };
});

const postMessageMock = vi.mocked(postMessage);
const getChapterPageMock = vi.mocked(getChapterPage);

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const OTHER_TABLE_ID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const seats: Seat[] = [
	makeSeat(),
	makeSeat({ id: "p1", role: "player", displayName: "Ana", joinedAt: 2 }),
	makeSeat({ id: "p2", role: "player", displayName: "Bia", joinedAt: 3 }),
];

const ACTION_PLACEHOLDER = "O que sua personagem faz?";
const SPEECH_PLACEHOLDER = "O que sua personagem diz?";
const GM_PLACEHOLDER = "Narre o que acontece…";
const SEND_ERROR = "Não foi possível enviar. Seu texto continua aqui.";

function setup(
	role: "gm" | "player",
	status: ConnectionStatus = "open",
	tableId = TABLE_ID,
): { store: AppStore; user: ReturnType<typeof userEvent.setup> } {
	const store = makeStore();
	const snapshot: Snapshot = makeSnapshot({
		table: { id: tableId, name: "A Sala Escura", createdAt: 1 },
		mySeatId: role === "gm" ? "gm" : "p1",
		seats: makeSeatList(seats),
	});
	store.dispatch(snapshotLoaded(snapshot));
	store.dispatch(connectionChanged(status));
	render(
		<Provider store={store}>
			<TooltipProvider>
				<Composer tableId={tableId} />
			</TooltipProvider>
		</Provider>,
	);
	return { store, user: userEvent.setup() };
}

function eventFor(type: TextBlockType, body: string, seq = 10): TableEvent {
	return makeEvent({ seq, type, seatId: "p1", body });
}

const sendButton = () => screen.getByRole("button", { name: "Enviar mensagem" });
/** Sets a long value at once (typing 8,000 characters one by one would be slow). */
const fill = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });

beforeEach(() => {
	postMessageMock.mockReset();
	getChapterPageMock.mockReset();
});

describe("a session reread from its beginning and then reopened (IN-02)", () => {
	const seqs = (store: AppStore) => store.getState().table.feed.story?.events.map((e) => e.seq);
	const closed = makeChapterList([makeChapter({ closedAt: 5 })], 2);
	const reopened = makeChapterList([makeChapter()], 3);
	const mine = eventFor("action", "Abro a porta.", 91);

	/** On the first page of Sessão 1, with more after it, when the GM reopens it. */
	function rereading() {
		const { store, user } = setup("player");
		const arg = { tableId: TABLE_ID, number: 1 };
		const first = makePage([eventFor("action", "Começo", 2)], { hasMoreAfter: true });
		store.dispatch(chaptersUpdated({ tableId: TABLE_ID, chapters: closed }));
		store.dispatch(showChapter.pending("request", arg));
		store.dispatch(showChapter.fulfilled(first, "request", arg));
		act(() => void store.dispatch(chaptersUpdated({ tableId: TABLE_ID, chapters: reopened })));
		return { store, user };
	}

	it("sending goes to the end of the session, where the message is", async () => {
		const { store, user } = rereading();
		expect(seqs(store)).toEqual([2]);
		postMessageMock.mockResolvedValue({ event: mine });
		// The page was read before the message was written: the message still shows, once.
		getChapterPageMock.mockResolvedValue(
			makePage([eventFor("action", "Fim", 90)], { hasMoreBefore: true }),
		);
		const box = screen.getByPlaceholderText(ACTION_PLACEHOLDER);
		await user.type(box, "Abro a porta.{Enter}");
		expect(getChapterPageMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 1, { from: undefined });
		expect(seqs(store)).toEqual([90, 91]);
		expect(store.getState().table.feed.openedFrom).toBe("end");
		expect(box).toHaveFocus();
	});

	it("a failed send leaves the reader where they are", async () => {
		const { store, user } = rereading();
		postMessageMock.mockRejectedValue(new ApiError("network"));
		await user.type(screen.getByPlaceholderText(ACTION_PLACEHOLDER), "Abro a porta.{Enter}");
		expect(getChapterPageMock).not.toHaveBeenCalled();
		expect(seqs(store)).toEqual([2]);
	});
});

describe("Composer for a player (D-08)", () => {
	it("defaults to 'Ação' with its helper and placeholder", () => {
		setup("player");
		const group = screen.getByRole("radiogroup", { name: "Tipo de mensagem" });
		expect(group).toBeInTheDocument();
		expect(screen.getByRole("radio", { name: "Ação" })).toHaveAttribute("aria-checked", "true");
		expect(screen.getByText("Descreva o que sua personagem faz.")).toBeInTheDocument();
		expect(screen.getByPlaceholderText(ACTION_PLACEHOLDER)).toHaveAccessibleName(
			ACTION_PLACEHOLDER,
		);
	});

	it("switches to 'Fala' with its helper and placeholder, and posts speech", async () => {
		const { user } = setup("player");
		postMessageMock.mockResolvedValue({ event: eventFor("speech", "Quem está aí?") });

		await user.click(screen.getByRole("radio", { name: "Fala" }));
		expect(screen.getByText("Escreva o que sua personagem diz, sem aspas.")).toBeInTheDocument();
		const box = screen.getByPlaceholderText(SPEECH_PLACEHOLDER);
		await user.type(box, "Quem está aí?{Enter}");

		expect(postMessageMock).toHaveBeenCalledWith(
			TABLE_ID,
			expect.objectContaining({ blocks: [{ type: "speech", text: "Quem está aí?" }] }),
		);
	});

	it("remembers the choice per table while the app is open", async () => {
		const { store, user } = setup("player");
		await user.click(screen.getByRole("radio", { name: "Fala" }));
		expect(store.getState().composer.modeByTable[TABLE_ID]).toBe("speech");
		// Leaving and reopening the table (same store) keeps 'Fala'.
		const { unmount } = render(
			<Provider store={store}>
				<TooltipProvider>
					<Composer tableId={TABLE_ID} />
				</TooltipProvider>
			</Provider>,
		);
		expect(screen.getAllByRole("radio", { name: "Fala" }).at(-1)).toHaveAttribute(
			"aria-checked",
			"true",
		);
		unmount();
		expect(store.getState().composer.modeByTable[OTHER_TABLE_ID]).toBeUndefined();
	});
});

describe("Composer for the GM (D-09)", () => {
	it("has no selector, a fixed 'Narração' label and the GM helper", () => {
		setup("gm");
		expect(screen.queryByRole("radiogroup", { name: "Tipo de mensagem" })).toBeNull();
		expect(screen.getByText("Narração")).toBeInTheDocument();
		expect(screen.getByText("Narre a cena. Fala de NPC vai dentro do texto.")).toBeInTheDocument();
		expect(screen.getByPlaceholderText(GM_PLACEHOLDER)).toBeInTheDocument();
	});

	it("posts narration, adds the event to the feed, clears the box and keeps focus", async () => {
		const { store, user } = setup("gm");
		const event = { ...eventFor("narration", "A porta range."), seatId: "gm" };
		postMessageMock.mockResolvedValue({ event });

		const box = screen.getByPlaceholderText(GM_PLACEHOLDER);
		await user.type(box, "A porta range.");
		await user.click(sendButton());

		expect(postMessageMock).toHaveBeenCalledWith(
			TABLE_ID,
			expect.objectContaining({ blocks: [{ type: "narration", text: "A porta range." }] }),
		);
		expect(store.getState().table.feed.story?.events).toContainEqual(event);
		expect(box).toHaveValue("");
		expect(box).toHaveFocus();
	});
});

describe("Composer whispering (FEED-04, D-01, D-03)", () => {
	const recipients = () => screen.getByRole("button", { name: /^Para quem vai a mensagem: / });
	const whisperButton = () => screen.getByRole("button", { name: "Enviar sussurro" });

	it("sends to the whole table until someone is chosen", async () => {
		const { user } = setup("gm");
		postMessageMock.mockResolvedValue({ event: eventFor("narration", "Oi") });
		await user.type(screen.getByPlaceholderText(GM_PLACEHOLDER), "Oi{Enter}");
		expect(postMessageMock.mock.calls[0]![1]).toMatchObject({ channel: "story", to: [] });
	});

	it("GM: a narration to Ana, with the outline on the box and 'Enviar sussurro'", async () => {
		const { user } = setup("gm");
		postMessageMock.mockResolvedValue({ event: eventFor("narration", "Um passo.") });
		const box = screen.getByPlaceholderText(GM_PLACEHOLDER);
		expect(box).not.toHaveClass("border-dashed");

		await user.click(recipients());
		await user.click(screen.getByRole("checkbox", { name: "Ana" }));
		await user.keyboard("{Escape}");
		expect(box).toHaveClass("border-dashed", "border-whisper-border");
		expect(box).toHaveAccessibleDescription("Sussurro: só os selecionados veem.");

		await user.type(box, "Um passo.");
		await user.click(whisperButton());
		expect(postMessageMock).toHaveBeenCalledWith(TABLE_ID, {
			channel: "story",
			blocks: [{ type: "narration", text: "Um passo." }],
			to: ["p1"],
			clientCmdId: expect.any(String),
		});
	});

	it("player: a whisper to the GM says that only the GM sees it, and keeps 'Fala'", async () => {
		const { user } = setup("player");
		postMessageMock.mockResolvedValue({ event: eventFor("speech", "Psiu") });
		await user.click(screen.getByRole("radio", { name: "Fala" }));
		await user.click(recipients());
		await user.click(screen.getByRole("checkbox", { name: "Bea Mestre" }));
		await user.keyboard("{Escape}");
		const box = screen.getByPlaceholderText(SPEECH_PLACEHOLDER);
		expect(box).toHaveAccessibleDescription("Sussurro: só o mestre vê.");
		await user.type(box, "Psiu{Enter}");
		expect(postMessageMock.mock.calls[0]![1]).toMatchObject({
			blocks: [{ type: "speech" }],
			to: ["gm"],
		});
	});
});

describe("Composer: the destination never changes by itself (FEED-04, T-02-04-04)", () => {
	const recipients = () => screen.getByRole("button", { name: /^Para quem vai a mensagem: / });
	const whisperButton = () => screen.getByRole("button", { name: "Enviar sussurro" });
	const gmBox = () => screen.getByPlaceholderText(GM_PLACEHOLDER);
	const GONE = /não está mais na mesa/;

	async function toggle(user: ReturnType<typeof userEvent.setup>, ...names: string[]) {
		await user.click(recipients());
		for (const name of names) await user.click(screen.getByRole("checkbox", { name }));
		await user.keyboard("{Escape}");
	}

	/** A `seats` push in which these people are not at the table any more. */
	function leave(store: AppStore, ...ids: string[]) {
		const now = seats.map((seat) =>
			ids.includes(seat.id) ? { ...seat, status: "inactive" as const } : seat,
		);
		act(() => {
			store.dispatch(seatsUpdated({ tableId: TABLE_ID, seats: makeSeatList(now, 2) }));
		});
	}

	it("a failed whisper sent again unchanged keeps its clientCmdId", async () => {
		const { user } = setup("gm");
		await toggle(user, "Ana");
		postMessageMock.mockRejectedValueOnce(new ApiError("network"));
		await user.type(gmBox(), "Psiu{Enter}");
		expect(await screen.findByText(SEND_ERROR)).toBeInTheDocument();
		postMessageMock.mockResolvedValueOnce({ event: eventFor("narration", "Psiu") });
		await user.click(screen.getByRole("button", { name: "Tentar de novo" }));
		const [first, second] = postMessageMock.mock.calls;
		expect(second![1].to).toEqual(["p1"]);
		expect(second![1].clientCmdId).toBe(first![1].clientCmdId);
	});

	it("a failed whisper sent to other people is another message, with a new clientCmdId", async () => {
		const { user } = setup("gm");
		await toggle(user, "Ana");
		postMessageMock.mockRejectedValueOnce(new ApiError("network"));
		await user.type(gmBox(), "Psiu{Enter}");
		expect(await screen.findByText(SEND_ERROR)).toBeInTheDocument();
		await toggle(user, "Ana", "Bia");
		expect(screen.queryByText(SEND_ERROR)).toBeNull();
		expect(gmBox()).toHaveValue("Psiu");
		postMessageMock.mockResolvedValueOnce({ event: eventFor("narration", "Psiu") });
		await user.click(whisperButton());
		const [first, second] = postMessageMock.mock.calls;
		expect(first![1].to).toEqual(["p1"]);
		expect(second![1].to).toEqual(["p2"]);
		expect(second![1].clientCmdId).not.toBe(first![1].clientCmdId);
	});

	it("the only recipient left: says who, and sends nothing until the person chooses", async () => {
		const { store, user } = setup("gm");
		await toggle(user, "Ana");
		await user.type(gmBox(), "Segredo");
		leave(store, "p1");

		const sentence =
			"Ana não está mais na mesa. Escolha para quem vai o sussurro ou volte para Todos.";
		expect(screen.getByRole("alert")).toHaveTextContent(sentence);
		expect(gmBox()).toHaveAccessibleDescription(sentence);
		expect(recipients()).toHaveTextContent(/^Para: escolha alguém$/);
		expect(whisperButton()).toBeDisabled();
		await user.type(gmBox(), "{Enter}");
		expect(postMessageMock).not.toHaveBeenCalled();
		expect(gmBox()).toHaveValue("Segredo");

		await user.click(screen.getByRole("button", { name: "Voltar para Todos" }));
		expect(screen.queryByText(GONE)).toBeNull();
		expect(sendButton()).toBeEnabled();
	});

	it("choosing another person clears it too", async () => {
		const { store, user } = setup("gm");
		await toggle(user, "Ana");
		await user.type(gmBox(), "Segredo");
		leave(store, "p1");
		await toggle(user, "Bia");
		expect(screen.queryByText(GONE)).toBeNull();
		postMessageMock.mockResolvedValueOnce({ event: eventFor("narration", "Segredo") });
		await user.click(whisperButton());
		expect(postMessageMock.mock.calls[0]![1].to).toEqual(["p2"]);
	});

	it("names everybody when more than one left", async () => {
		const { store, user } = setup("gm");
		await toggle(user, "Ana", "Bia");
		leave(store, "p1", "p2");
		expect(screen.getByRole("alert")).toHaveTextContent(
			"Ana e Bia não estão mais na mesa. Escolha para quem vai o sussurro ou volte para Todos.",
		);
	});

	it("one of two recipients left: the whisper goes on to the other", async () => {
		const { store, user } = setup("gm");
		await toggle(user, "Ana", "Bia");
		leave(store, "p1");
		expect(recipients()).toHaveTextContent(/^Para: Bia$/);
		expect(screen.queryByText(GONE)).toBeNull();
		postMessageMock.mockResolvedValueOnce({ event: eventFor("narration", "Psiu") });
		await user.type(gmBox(), "Psiu{Enter}");
		expect(postMessageMock.mock.calls[0]![1].to).toEqual(["p2"]);
	});

	it("stays after a send and after leaving the table and coming back", async () => {
		const store = makeStore();
		const open = (id: string) =>
			act(() => {
				store.dispatch(
					snapshotLoaded(
						makeSnapshot({
							table: { id, name: "Mesa", createdAt: 1 },
							seats: makeSeatList(seats),
						}),
					),
				);
				store.dispatch(connectionChanged("open"));
			});
		const screenOf = (id: string) => (
			<Provider store={store}>
				<TooltipProvider>
					<Composer key={id} tableId={id} />
				</TooltipProvider>
			</Provider>
		);
		open(TABLE_ID);
		const user = userEvent.setup();
		const { rerender } = render(screenOf(TABLE_ID));
		await toggle(user, "Ana");
		postMessageMock.mockResolvedValueOnce({ event: eventFor("narration", "Psiu") });
		await user.type(gmBox(), "Psiu{Enter}");
		expect(gmBox()).toHaveValue("");
		expect(recipients()).toHaveTextContent(/^Para: Ana$/);

		open(OTHER_TABLE_ID);
		rerender(screenOf(OTHER_TABLE_ID));
		expect(recipients()).toHaveTextContent(/^Para: Todos$/);
		open(TABLE_ID);
		rerender(screenOf(TABLE_ID));
		expect(recipients()).toHaveTextContent(/^Para: Ana$/);
	});
});

describe("Composer keys", () => {
	it("sends on Enter and adds a line on Shift+Enter", async () => {
		const { user } = setup("gm");
		postMessageMock.mockResolvedValue({ event: eventFor("narration", "a\nb") });
		const box = screen.getByPlaceholderText(GM_PLACEHOLDER);

		await user.type(box, "a{Shift>}{Enter}{/Shift}b");
		expect(box).toHaveValue("a\nb");
		expect(postMessageMock).not.toHaveBeenCalled();

		await user.type(box, "{Enter}");
		expect(postMessageMock).toHaveBeenCalledTimes(1);
		expect(postMessageMock.mock.calls[0]![1].blocks).toEqual([{ type: "narration", text: "a\nb" }]);
	});

	it("does not send on Enter during IME composition", () => {
		setup("gm");
		const box = screen.getByPlaceholderText(GM_PLACEHOLDER);
		fill(box, "かな");
		fireEvent.keyDown(box, { key: "Enter", isComposing: true });
		expect(postMessageMock).not.toHaveBeenCalled();
	});
});

describe("Composer counter (D-12)", () => {
	it("is hidden below 6.400 and shows '6.400 / 8.000' at 6.400", () => {
		setup("gm");
		const box = screen.getByPlaceholderText(GM_PLACEHOLDER);
		fill(box, "a".repeat(6399));
		expect(screen.queryByText(/\/ 8\.000/)).toBeNull();
		fill(box, "a".repeat(6400));
		const counter = screen.getByText("6.400 / 8.000");
		expect(counter).not.toHaveAttribute("aria-live");
	});

	it("is announced live from 7.600", () => {
		setup("gm");
		fill(screen.getByPlaceholderText(GM_PLACEHOLDER), "a".repeat(7600));
		expect(screen.getByText("7.600 / 8.000")).toHaveAttribute("aria-live", "polite");
	});

	it("shows the excess above 8.000, marks the box invalid and disables 'Enviar', without cutting", () => {
		setup("gm");
		const box = screen.getByPlaceholderText(GM_PLACEHOLDER);
		fill(box, "a".repeat(8100));
		const counter = screen.getByText("8.100 / 8.000 · 100 acima do limite");
		expect(counter).toHaveClass("text-destructive");
		expect(box).toHaveAttribute("aria-invalid", "true");
		expect(sendButton()).toBeDisabled();
		expect((box as HTMLTextAreaElement).value).toHaveLength(8100);
		expect(box).not.toHaveAttribute("maxlength");
	});
});

describe("Composer sending (D-12, T-06-07)", () => {
	it("disables 'Enviar' for empty or whitespace text and without connection", async () => {
		const { store, user } = setup("gm");
		expect(sendButton()).toBeDisabled();
		const box = screen.getByPlaceholderText(GM_PLACEHOLDER);
		await user.type(box, "   ");
		expect(sendButton()).toBeDisabled();
		await user.type(box, "texto");
		expect(sendButton()).toBeEnabled();

		act(() => {
			store.dispatch(connectionChanged("reconnecting"));
		});
		expect(sendButton()).toBeDisabled();
		expect(screen.getByText("Sem conexão. Seu texto fica guardado aqui.")).toBeInTheDocument();
		expect(box).toHaveValue("   texto");
	});

	it("shows 'Enviando…' with a read-only box while the post is in flight", async () => {
		const { user } = setup("gm");
		let resolve: (value: { event: TableEvent }) => void = () => {};
		postMessageMock.mockReturnValue(new Promise((r) => (resolve = r)));
		const box = screen.getByPlaceholderText(GM_PLACEHOLDER);
		await user.type(box, "Narração longa{Enter}");

		expect(screen.getByRole("button", { name: "Enviar mensagem" })).toHaveTextContent("Enviando…");
		expect(box).toHaveAttribute("readonly");
		expect(box).toHaveValue("Narração longa");

		await act(async () => resolve({ event: eventFor("narration", "Narração longa") }));
		expect(box).toHaveValue("");
	});

	it("keeps the text after a failure and retries with the same clientCmdId", async () => {
		const { user } = setup("gm");
		postMessageMock.mockRejectedValueOnce(new ApiError("network"));
		const box = screen.getByPlaceholderText(GM_PLACEHOLDER);
		await user.type(box, "Não se perca.{Enter}");

		expect(await screen.findByText(SEND_ERROR)).toBeInTheDocument();
		expect(box).toHaveValue("Não se perca.");

		postMessageMock.mockResolvedValueOnce({ event: eventFor("narration", "Não se perca.") });
		await user.click(screen.getByRole("button", { name: "Tentar de novo" }));

		expect(postMessageMock).toHaveBeenCalledTimes(2);
		const [first, second] = postMessageMock.mock.calls;
		expect(second![1].clientCmdId).toBe(first![1].clientCmdId);
		expect(box).toHaveValue("");
		expect(screen.queryByText(SEND_ERROR)).toBeNull();
	});

	it("a failed action sent as speech is another message: no error left and a new clientCmdId", async () => {
		const { user } = setup("player");
		postMessageMock.mockRejectedValueOnce(new ApiError("network"));
		await user.type(screen.getByPlaceholderText(ACTION_PLACEHOLDER), "Corro!{Enter}");
		expect(await screen.findByText(SEND_ERROR)).toBeInTheDocument();

		await user.click(screen.getByRole("radio", { name: "Fala" }));
		expect(screen.queryByText(SEND_ERROR)).toBeNull();
		postMessageMock.mockResolvedValueOnce({ event: eventFor("speech", "Corro!") });
		await user.click(sendButton());
		const [first, second] = postMessageMock.mock.calls;
		expect(second![1]).toMatchObject({ blocks: [{ type: "speech", text: "Corro!" }] });
		expect(second![1].clientCmdId).not.toBe(first![1].clientCmdId);
	});

	it("uses a new clientCmdId for the next message after a success", async () => {
		const { user } = setup("gm");
		postMessageMock.mockResolvedValue({ event: eventFor("narration", "x") });
		const box = screen.getByPlaceholderText(GM_PLACEHOLDER);
		await user.type(box, "um{Enter}");
		await user.type(box, "dois{Enter}");
		const [first, second] = postMessageMock.mock.calls;
		expect(second![1].clientCmdId).not.toBe(first![1].clientCmdId);
	});
});

describe("Composer when the session closes under a send (409 no_open_chapter, Phase 2 D-15)", () => {
	const NO_SESSION =
		"Nenhuma sessão está aberta agora. A história continua quando o mestre abrir a próxima.";
	const list = (revision: number, closedAt: number | null) =>
		chaptersUpdated({
			tableId: TABLE_ID,
			chapters: makeChapterList([makeChapter({ closedAt })], revision),
		});
	const box = () => screen.getByPlaceholderText(ACTION_PLACEHOLDER);

	it("keeps the text and says that no session is open", async () => {
		const { user } = setup("player");
		postMessageMock.mockRejectedValueOnce(new ApiError("no_open_chapter"));
		await user.type(box(), "Corro!{Enter}");
		expect(await screen.findByRole("alert")).toHaveTextContent(NO_SESSION);
		expect(screen.queryByText(SEND_ERROR)).toBeNull();
		expect(box()).toHaveValue("Corro!");
	});

	it.each(["the refusal first", "the closed list first"])(
		"after the session came back (%s) the sentence is gone, and the text goes with the same id",
		async (order) => {
			const { store, user } = setup("player");
			let refuse: (error: ApiError) => void = () => {};
			postMessageMock.mockReturnValueOnce(new Promise((_, reject) => (refuse = reject)));
			await user.type(box(), "Corro!{Enter}");
			const steps = [
				async () => refuse(new ApiError("no_open_chapter")),
				async () => void store.dispatch(list(2, 9)),
			];
			if (order === "the closed list first") steps.reverse();
			for (const step of steps) await act(step);
			act(() => void store.dispatch(list(3, null)));

			expect(screen.queryByRole("alert")).toBeNull();
			expect(box()).toHaveValue("Corro!");
			postMessageMock.mockResolvedValueOnce({ event: eventFor("action", "Corro!") });
			await user.click(sendButton());
			const [first, second] = postMessageMock.mock.calls;
			expect(second![1]).toEqual(first![1]);
			expect(box()).toHaveValue("");
		},
	);
});
