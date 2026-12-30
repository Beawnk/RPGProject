import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
	messageCounter,
	type Seat,
	type Snapshot,
	type TableEvent,
	type TextBlockType,
} from "@rpg/core";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiError, getChapterPage, postMessage } from "@/services/api";
import { draftChanged } from "@/store/composerSlice";
import { connectionChanged, type ConnectionStatus } from "@/store/connectionSlice";
import { makeStore, type AppStore } from "@/store/store";
import {
	chaptersUpdated,
	eventsReceived,
	seatsUpdated,
	showChapter,
	snapshotLoaded,
} from "@/store/tableSlice";
import { MessageItem } from "@/features/feed/MessageItem";
import { describeWhisperAnswers } from "@/test/whisperAnswers";
import { Composer } from "./Composer";
import {
	makeChapter,
	makeChapterList,
	makeCurrentEvent,
	makeEdit,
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
const SEND_ERROR = "Não foi possível enviar.";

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
const dotsOf = (element: HTMLElement) => element.querySelector('[data-slot="loading-dots"]');
const addButton = () => screen.getByRole("button", { name: "Adicionar ação ou fala" });
const queryAddButton = () => screen.queryByRole("button", { name: "Adicionar ação ou fala" });
const HELPER = "Use + para adicionar outra ação ou fala.";
const SPEECH_HELPER = "Escreva sem aspas. Use + para adicionar outra ação ou fala.";

/** "+" and then the item: the new block (or the empty one) takes that type and the focus. */
async function add(user: ReturnType<typeof userEvent.setup>, name: "Ação" | "Fala") {
	await user.click(addButton());
	await user.click(await screen.findByRole("menuitem", { name }));
}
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
	it("opens with one empty action block, its helper, placeholder and the '+'", () => {
		setup("player");
		expect(screen.queryByRole("radiogroup")).toBeNull();
		expect(screen.getByText("Ação")).toHaveClass("text-feed-action");
		expect(screen.getAllByText(HELPER)).toHaveLength(2);
		expect(screen.getByPlaceholderText(ACTION_PLACEHOLDER)).toHaveAccessibleName(
			ACTION_PLACEHOLDER,
		);
		expect(screen.getAllByRole("textbox")).toHaveLength(1);
		expect(addButton()).toHaveClass("[&>svg:first-of-type]:text-feed-action");
		expect(addButton()).not.toHaveClass("[&>svg:first-of-type]:text-outline-icon");
		expect(sendButton()).toBeDisabled();
	});

	it("'+' and 'Fala' on the empty block change its type, with the focus in it, and post speech", async () => {
		const { user } = setup("player");
		postMessageMock.mockResolvedValue({ event: eventFor("speech", "Quem está aí?") });
		const first = screen.getByRole("textbox");

		await add(user, "Fala");
		expect(screen.getByRole("textbox")).toBe(first);
		expect(first).toHaveFocus();
		expect(screen.getByPlaceholderText(SPEECH_PLACEHOLDER)).toBe(first);
		expect(screen.getByText(SPEECH_HELPER)).toBeInTheDocument();
		await user.type(first, "Quem está aí?{Enter}");

		expect(postMessageMock).toHaveBeenCalledWith(
			TABLE_ID,
			expect.objectContaining({ blocks: [{ type: "speech", text: "Quem está aí?" }] }),
		);
	});

	it("an action and a speech are written together and go as one message, without ids", async () => {
		const { user } = setup("player");
		postMessageMock.mockResolvedValue({ event: eventFor("action", "Encosto a mão na porta.") });
		await user.type(screen.getByRole("textbox"), "Encosto a mão na porta.");
		await add(user, "Fala");
		const speech = screen.getByPlaceholderText(SPEECH_PLACEHOLDER);
		expect(speech).toHaveFocus();
		await user.type(speech, "Tem alguém aí?{Enter}");

		expect(postMessageMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, {
			channel: "story",
			blocks: [
				{ type: "action", text: "Encosto a mão na porta." },
				{ type: "speech", text: "Tem alguém aí?" },
			],
			to: [],
			replyTo: null,
			clientCmdId: expect.any(String),
		});
	});

	it("leaves an empty block among written ones out of the send", async () => {
		const { user } = setup("player");
		postMessageMock.mockResolvedValue({ event: eventFor("action", "Corro.") });
		await user.type(screen.getByRole("textbox"), "Corro.");
		await add(user, "Fala");
		await user.click(sendButton());
		expect(postMessageMock.mock.calls[0]![1].blocks).toEqual([{ type: "action", text: "Corro." }]);
	});

	it("keeps the box in use, its focus and cursor, from one block to two", async () => {
		const { user } = setup("player");
		const box = screen.getByRole<HTMLTextAreaElement>("textbox");
		await user.type(box, "Abro a porta.");
		box.setSelectionRange(4, 4);
		fireEvent.pointerDown(addButton(), { button: 0, ctrlKey: false });
		fireEvent.click(await screen.findByRole("menuitem", { name: "Fala" }));
		const boxes = screen.getAllByRole("textbox");
		expect(boxes).toHaveLength(2);
		expect(boxes[0]).toBe(box);
		expect(box.selectionStart).toBe(4);
		expect(boxes[1]).toHaveFocus();
		expect(boxes[1]).toHaveAttribute("id", "story-composer");
		expect(box).not.toHaveAttribute("id");

		// Back to one block with the "X": the same box, with the cursor where the person left it.
		await user.click(screen.getByRole("button", { name: "Remover fala, bloco 2 de 2" }));
		expect(screen.getByRole("textbox")).toBe(box);
		expect(box).toHaveFocus();
		expect(box.selectionStart).toBe(4);
	});

	it("goes back to one empty block of the first type sent, and remembers it per table", async () => {
		const { store, user } = setup("player");
		postMessageMock.mockResolvedValue({ event: eventFor("speech", "Quem está aí?") });
		await add(user, "Fala");
		await user.type(screen.getByRole("textbox"), "Quem está aí?");
		await add(user, "Ação");
		await user.type(screen.getByPlaceholderText(ACTION_PLACEHOLDER), "Espero.{Enter}");

		const box = screen.getByRole("textbox");
		expect(box).toHaveValue("");
		expect(box).toHaveAttribute("placeholder", SPEECH_PLACEHOLDER);
		expect(box).toHaveFocus();
		expect(store.getState().composer.firstTypeByTable).toEqual({ [TABLE_ID]: "speech" });
		expect(store.getState().composer.firstTypeByTable[OTHER_TABLE_ID]).toBeUndefined();
	});
});

describe("Composer for the GM (D-09)", () => {
	it("has no '+', a fixed 'Narração' label and the GM helper", () => {
		setup("gm");
		expect(queryAddButton()).toBeNull();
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

describe("Composer answering a message (FEED-11, Phase 2.1 UI-SPEC 'Responder')", () => {
	const REFUSED =
		"Esta mensagem não aceita mais resposta. Cancele a resposta para enviar só o texto.";
	const theirs = makeEvent({ seq: 7, type: "speech", seatId: "p2", body: "Tem alguém aí?" });
	const mine = makeEvent({ seq: 8, type: "action", seatId: "p1", body: "Encosto na porta." });
	const recipients = () => screen.getByRole("button", { name: /^Para quem vai a mensagem: / });
	const firstBox = () => screen.getByPlaceholderText(ACTION_PLACEHOLDER);
	const cancelButton = () => screen.queryByRole("button", { name: "Cancelar resposta" });
	/** What the band says, or null without one. */
	const band = () => cancelButton()?.parentElement?.textContent ?? null;
	const OF_BIA = "Respondendo a Bia“Tem alguém aí?”";
	const OF_MINE = "Respondendo à sua mensagemEncosto na porta.";
	const answerTo = (user: ReturnType<typeof userEvent.setup>, name: string) =>
		user.click(screen.getByRole("button", { name }));
	const answerBia = (user: ReturnType<typeof userEvent.setup>) => answerTo(user, "Responder a Bia");

	/** Ana's composer under two messages. `inWindow` false: the window no longer holds them. */
	function setupWithFeed({ inWindow = true } = {}) {
		const store = makeStore();
		const events = [theirs, mine];
		const page = makePage([eventFor("action", "Depois.", 90)], { hasMoreBefore: true });
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
					mySeatId: "p1",
					seats: makeSeatList(seats),
					events,
					...(!inWindow && { headSeq: 90, story: { chapterNumber: 1, page } }),
				}),
			),
		);
		store.dispatch(connectionChanged("open"));
		render(
			<Provider store={store}>
				<TooltipProvider>
					<MessageItem event={makeCurrentEvent(theirs)} authorName="Bia" />
					<MessageItem event={makeCurrentEvent(mine)} authorName="Ana" />
					<Composer tableId={TABLE_ID} />
				</TooltipProvider>
			</Provider>,
		);
		return { store, user: userEvent.setup() };
	}
	/** A send the test answers by hand. */
	function heldSend() {
		let resolve: (value: { event: TableEvent }) => void = () => {};
		let reject: (reason: unknown) => void = () => {};
		postMessageMock.mockReturnValueOnce(
			new Promise((yes, no) => {
				resolve = yes;
				reject = no;
			}),
		);
		return {
			arrives: () => act(async () => resolve({ event: eventFor("action", "Bato.", 91) })),
			fails: (code: ApiError["code"]) => act(async () => reject(new ApiError(code))),
		};
	}

	it("'Responder' shows whose message it is, goes to the box, and the send says which one", async () => {
		const { user } = setupWithFeed();
		postMessageMock.mockResolvedValue({ event: eventFor("action", "Bato na porta.", 91) });
		await answerBia(user);
		expect(band()).toBe(OF_BIA);
		expect(cancelButton()!.parentElement).toHaveClass("h-9", "bg-frame");
		expect(within(cancelButton()!.parentElement!).getByText("Bia").tagName).toBe("BDI");
		expect(firstBox()).toHaveFocus();
		await user.type(firstBox(), "Bato na porta.{Enter}");
		expect(postMessageMock.mock.calls[0]![1]).toMatchObject({ replyTo: 7, to: [] });
		expect(band()).toBeNull();
	});

	it("goes to the box of the last block, with the text already written still there", async () => {
		const { user } = setupWithFeed();
		await user.type(firstBox(), "Paro.");
		await add(user, "Fala");
		await user.click(screen.getByRole("textbox", { name: "Ação, bloco 1 de 2" }));
		await answerBia(user);
		expect(screen.getByRole("textbox", { name: "Fala, bloco 2 de 2" })).toHaveFocus();
		expect(screen.getByRole("textbox", { name: "Ação, bloco 1 de 2" })).toHaveValue("Paro.");
	});

	it("the X cancels: the band goes, the text and 'Para:' stay, the focus is in the box", async () => {
		const { user } = setupWithFeed();
		await user.click(recipients());
		await user.click(screen.getByRole("checkbox", { name: "Bia" }));
		await user.keyboard("{Escape}");
		await answerBia(user);
		await user.type(firstBox(), "Bato.");
		await user.click(cancelButton()!);
		expect(band()).toBeNull();
		expect(firstBox()).toHaveValue("Bato.");
		expect(firstBox()).toHaveFocus();
		expect(recipients()).toHaveTextContent(/^Para: Bia$/);
	});

	it("Esc in any box cancels and stays in that box; without an answer it does nothing", async () => {
		const { user } = setupWithFeed();
		await user.type(firstBox(), "Paro.");
		await add(user, "Fala");
		await user.keyboard("Oi?");
		const [action, speech] = screen.getAllByRole("textbox");
		for (const box of [action!, speech!]) {
			expect(box).not.toHaveAttribute("data-owns-escape");
			await answerBia(user);
			expect(action).toHaveAttribute("data-owns-escape");
			expect(speech).toHaveAttribute("data-owns-escape");
			await user.click(box);
			// The Esc that closes the list of an IME is not the person's.
			fireEvent.keyDown(box, { key: "Escape", isComposing: true });
			expect(band()).toBe(OF_BIA);
			await user.keyboard("{Escape}");
			expect(band()).toBeNull();
			expect(box).toHaveFocus();
			await user.keyboard("{Escape}");
			expect(box).toHaveFocus();
		}
		expect(action).toHaveValue("Paro.");
		expect(speech).toHaveValue("Oi?");
	});

	it("choosing another message takes the place of the answer in progress and keeps the text", async () => {
		const { user } = setupWithFeed();
		postMessageMock.mockResolvedValue({ event: eventFor("action", "Bato.", 91) });
		await answerBia(user);
		await user.type(firstBox(), "Bato.");
		await answerTo(user, "Responder à sua mensagem");
		expect(band()).toBe(OF_MINE);
		expect(firstBox()).toHaveValue("Bato.");
		await user.keyboard("{Enter}");
		expect(postMessageMock.mock.calls[0]![1].replyTo).toBe(8);
	});

	it("an open edit and an answer do not close each other", async () => {
		const { user } = setupWithFeed();
		await user.click(screen.getByRole("button", { name: "Editar mensagem" }));
		await answerBia(user);
		const editBox = screen.getByRole("textbox", { name: "Texto da mensagem" });
		expect(band()).toBe(OF_BIA);
		await user.click(editBox);
		await user.keyboard("{Escape}");
		expect(screen.queryByRole("textbox", { name: "Texto da mensagem" })).toBeNull();
		expect(band()).toBe(OF_BIA);
		await user.click(screen.getByRole("button", { name: "Editar mensagem" }));
		await user.click(cancelButton()!);
		expect(screen.getByRole("textbox", { name: "Texto da mensagem" })).toBeInTheDocument();
	});

	it("after sending, 'Para:' stays as it was", async () => {
		const { user } = setupWithFeed();
		postMessageMock.mockResolvedValue({ event: eventFor("action", "Psiu.", 91) });
		await user.click(recipients());
		await user.click(screen.getByRole("checkbox", { name: "Bia" }));
		await user.keyboard("{Escape}");
		await answerBia(user);
		await user.type(firstBox(), "Psiu.{Enter}");
		expect(postMessageMock.mock.calls[0]![1]).toMatchObject({ replyTo: 7, to: ["p2"] });
		expect(band()).toBeNull();
		expect(recipients()).toHaveTextContent(/^Para: Bia$/);
	});

	it("a failed send keeps the band and the id; without the answer it is another message", async () => {
		const { user } = setupWithFeed();
		postMessageMock.mockRejectedValue(new ApiError("network"));
		await answerBia(user);
		await user.type(firstBox(), "Bato.{Enter}");
		expect(await screen.findByRole("alert")).toHaveTextContent(SEND_ERROR);
		expect(band()).toBe(OF_BIA);
		await user.click(screen.getByRole("button", { name: "Tentar novamente" }));
		await screen.findByRole("alert");
		await user.click(cancelButton()!);
		expect(screen.queryByRole("alert")).toBeNull();
		await user.keyboard("{Enter}");
		const sent = postMessageMock.mock.calls.map(([, message]) => message);
		expect(sent.map((message) => message.replyTo)).toEqual([7, 7, null]);
		expect(sent[1]!.clientCmdId).toBe(sent[0]!.clientCmdId);
		expect(sent[2]!.clientCmdId).not.toBe(sent[0]!.clientCmdId);
	});

	it.each(["arrives", "fails"] as const)(
		"while it sends, nothing about the answer changes; once it %s, everything answers again",
		async (end) => {
			const { user } = setupWithFeed();
			const send = heldSend();
			await answerBia(user);
			await user.type(firstBox(), "Bato.{Enter}");
			const other = screen.getByRole("button", { name: "Responder à sua mensagem" });

			expect(cancelButton()).toBeDisabled();
			fireEvent.keyDown(firstBox(), { key: "Escape" });
			expect(other).toHaveAttribute("aria-disabled", "true");
			await user.click(other);
			expect(band()).toBe(OF_BIA);
			expect(recipients()).toHaveTextContent(/^Para: Todos$/);

			if (end === "arrives") {
				await send.arrives();
				expect(band()).toBeNull();
			} else {
				await send.fails("network");
				expect(band()).toBe(OF_BIA);
				expect(cancelButton()).toBeEnabled();
			}
			expect(other).not.toHaveAttribute("aria-disabled");
			await user.click(other);
			expect(band()).toBe(OF_MINE);
			await user.keyboard("{Escape}");
			expect(band()).toBeNull();
		},
	);

	it("refused by the server: one sentence, 'Enviar' off whatever is typed, until it is cancelled", async () => {
		const { user } = setupWithFeed();
		postMessageMock.mockRejectedValueOnce(new ApiError("reply_unavailable"));
		await answerBia(user);
		await user.type(firstBox(), "Bato.{Enter}");
		expect(await screen.findByRole("alert")).toHaveTextContent(REFUSED);
		expect(screen.queryByText(SEND_ERROR)).toBeNull();
		expect(screen.queryByRole("button", { name: "Tentar novamente" })).toBeNull();
		expect(sendButton()).toBeDisabled();
		expect(band()).toBe(OF_BIA);
		await user.type(firstBox(), " De novo.{Enter}");
		expect(screen.getByRole("alert")).toHaveTextContent(REFUSED);
		expect(postMessageMock).toHaveBeenCalledTimes(1);
		expect(firstBox()).toHaveValue("Bato. De novo.");

		await user.click(cancelButton()!);
		expect(screen.queryByRole("alert")).toBeNull();
		expect(sendButton()).toBeEnabled();
	});

	it("choosing another message also ends the refusal", async () => {
		const { user } = setupWithFeed();
		postMessageMock.mockRejectedValueOnce(new ApiError("reply_unavailable"));
		await answerBia(user);
		await user.type(firstBox(), "Bato.{Enter}");
		await screen.findByRole("alert");
		await answerTo(user, "Responder à sua mensagem");
		expect(screen.queryByRole("alert")).toBeNull();
		expect(sendButton()).toBeEnabled();
	});

	it("another session opened meanwhile: the sentence shows at once, without trying to send", async () => {
		const { store, user } = setupWithFeed();
		await answerBia(user);
		await user.type(firstBox(), "Bato.");
		expect(screen.queryByRole("alert")).toBeNull();
		const chapters = makeChapterList(
			[makeChapter({ closedAt: 5 }), makeChapter({ number: 2, openedAt: 5 })],
			2,
		);
		act(() => void store.dispatch(chaptersUpdated({ tableId: TABLE_ID, chapters })));
		expect(screen.getByRole("alert")).toHaveTextContent(REFUSED);
		expect(sendButton()).toBeDisabled();
		expect(band()).toBe(OF_BIA);
		expect(firstBox()).toHaveValue("Bato.");
		await user.click(cancelButton()!);
		expect(sendButton()).toBeEnabled();
		expect(postMessageMock).not.toHaveBeenCalled();
	});

	it("one notice at a time: the refused answer comes before the whisper with nobody left", async () => {
		const { store, user } = setupWithFeed();
		await user.click(recipients());
		await user.click(screen.getByRole("checkbox", { name: "Bia" }));
		await user.keyboard("{Escape}");
		postMessageMock.mockRejectedValueOnce(new ApiError("reply_unavailable"));
		await answerBia(user);
		await user.type(firstBox(), "Psiu.{Enter}");
		await screen.findByRole("alert");
		const left = makeSeatList([seats[0]!, seats[1]!, { ...seats[2]!, status: "inactive" }], 2);
		act(() => void store.dispatch(seatsUpdated({ tableId: TABLE_ID, seats: left })));
		expect(screen.getByRole("alert")).toHaveTextContent(REFUSED);
		await user.click(cancelButton()!);
		expect(screen.getByRole("alert")).toHaveTextContent(/^Bia não está mais na mesa\./);
	});

	it.each([
		["in the window", true],
		["out of the window", false],
	])("the original edited live, %s: the band says the new text", async (_where, inWindow) => {
		const { store, user } = setupWithFeed({ inWindow });
		await answerBia(user);
		const events = [makeEdit(95, theirs, "Quem está aí?")];
		act(() => void store.dispatch(eventsReceived({ tableId: TABLE_ID, events })));
		expect(band()).toBe("Respondendo a Bia“Quem está aí?”");
	});

	it("the name in the band follows a rename", async () => {
		const { store, user } = setupWithFeed();
		await answerBia(user);
		const renamed = seats.map((seat) =>
			seat.id === "p2" ? { ...seat, displayName: "Bia Costa" } : seat,
		);
		act(() => {
			store.dispatch(seatsUpdated({ tableId: TABLE_ID, seats: makeSeatList(renamed, 2) }));
		});
		expect(band()).toBe("Respondendo a Bia Costa“Tem alguém aí?”");
	});
});

describeWhisperAnswers({ channel: "story", Composer, box: ACTION_PLACEHOLDER });

describe("Composer: 'Desfazer' after cancelling the answer to a whisper (FEED-11, backstop)", () => {
	it("a secret written in a block and removed comes back to the whisper, never to 'Todos'", async () => {
		const store = makeStore();
		const whisper = makeEvent({
			seq: 7,
			type: "speech",
			seatId: "p2",
			body: "Psiu.",
			audience: { kind: "whisper", to: ["p1"] },
		});
		const seatList = makeSeatList(seats);
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
					mySeatId: "p1",
					seats: seatList,
					events: [whisper],
				}),
			),
		);
		store.dispatch(connectionChanged("open"));
		render(
			<Provider store={store}>
				<TooltipProvider>
					<MessageItem event={makeCurrentEvent(whisper)} authorName="Bia" />
					<Composer tableId={TABLE_ID} />
				</TooltipProvider>
			</Provider>,
		);
		const user = userEvent.setup();
		const para = () => screen.getByRole("button", { name: /^Para quem vai a mensagem: / });
		expect(para()).toHaveTextContent(/^Para: Todos$/);

		await user.click(screen.getByRole("button", { name: "Responder a Bia" }));
		await user.type(screen.getByRole("textbox"), "Eu sei quem foi.");
		await add(user, "Fala");
		await user.click(screen.getByRole("button", { name: "Remover ação, bloco 1 de 2" }));
		expect(para()).toHaveTextContent(/^Para: Bia$/);
		await user.keyboard("{Escape}");
		expect(screen.queryByRole("button", { name: "Cancelar resposta" })).toBeNull();
		expect(para()).toHaveTextContent(/^Para: Bia$/);
		await user.click(screen.getByRole("button", { name: "Desfazer remoção" }));
		expect(screen.getByDisplayValue("Eu sei quem foi.")).toBeInTheDocument();
		expect(para()).toHaveTextContent(/^Para: Bia$/);
		postMessageMock.mockResolvedValue({ event: eventFor("action", "Eu sei quem foi.") });
		await user.keyboard("{Enter}");
		expect(postMessageMock.mock.calls[0]![1]).toMatchObject({ to: ["p2"], replyTo: null });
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
			replyTo: null,
			clientCmdId: expect.any(String),
		});
	});

	it("player: a whisper to the GM says that only the GM sees it, and keeps 'Fala'", async () => {
		const { user } = setup("player");
		postMessageMock.mockResolvedValue({ event: eventFor("speech", "Psiu") });
		await add(user, "Fala");
		await user.click(recipients());
		await user.click(screen.getByRole("checkbox", { name: "Bea Mestre" }));
		await user.keyboard("{Escape}");
		const box = screen.getByPlaceholderText(SPEECH_PLACEHOLDER);
		expect(box).toHaveAccessibleDescription("Sussurro: só o mestre vê.");
		expect(box).toHaveClass("border-dashed", "border-whisper-border");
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
		await user.click(screen.getByRole("button", { name: "Tentar novamente" }));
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

	it("a repeated Enter (the one that chose an item, held) neither sends nor breaks the line", () => {
		setup("gm");
		const box = screen.getByPlaceholderText(GM_PLACEHOLDER);
		fill(box, "texto");
		expect(fireEvent.keyDown(box, { key: "Enter", repeat: true })).toBe(false);
		expect(postMessageMock).not.toHaveBeenCalled();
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

	it("waits with three dots over the hidden icon and text, named 'Enviando…'", async () => {
		const { user } = setup("gm");
		let resolve: (value: { event: TableEvent }) => void = () => {};
		postMessageMock.mockReturnValue(new Promise((r) => (resolve = r)));
		const button = sendButton();
		expect(dotsOf(button)).toBeNull();
		const box = screen.getByPlaceholderText(GM_PLACEHOLDER);
		await user.type(box, "Narração longa{Enter}");

		// The same button: what it had stays in the page, so it measures the same (D-20).
		expect(screen.getByRole("button", { name: "Enviando…" })).toBe(button);
		expect(button).toHaveAttribute("aria-busy", "true");
		expect(button).toBeDisabled();
		expect(button).toHaveClass("disabled:opacity-100");
		expect(button.querySelector(".lucide-send")).toHaveClass("invisible");
		expect(within(button).getByText("Enviar")).toHaveClass("invisible");
		expect(button).toHaveTextContent(/^Enviar$/);
		expect(dotsOf(button)).toHaveAttribute("viewBox", "0 0 24 16");
		expect(dotsOf(button)).toHaveClass("absolute");
		expect(box).toHaveAttribute("readonly");
		expect(box).toHaveValue("Narração longa");

		await act(async () => resolve({ event: eventFor("narration", "Narração longa") }));
		expect(box).toHaveValue("");
		expect(sendButton()).toBe(button);
		expect(button).not.toHaveAttribute("aria-busy");
		expect(dotsOf(button)).toBeNull();
	});

	it("keeps the text after a failure and retries with the same clientCmdId", async () => {
		const { user } = setup("gm");
		postMessageMock.mockRejectedValueOnce(new ApiError("network"));
		const box = screen.getByPlaceholderText(GM_PLACEHOLDER);
		await user.type(box, "Não se perca.{Enter}");

		// Only the sentence is announced, not the button beside it.
		expect((await screen.findByRole("alert")).textContent).toBe(SEND_ERROR);
		expect(box).toHaveValue("Não se perca.");

		postMessageMock.mockResolvedValueOnce({ event: eventFor("narration", "Não se perca.") });
		await user.click(screen.getByRole("button", { name: "Tentar novamente" }));

		expect(postMessageMock).toHaveBeenCalledTimes(2);
		const [first, second] = postMessageMock.mock.calls;
		expect(second![1].clientCmdId).toBe(first![1].clientCmdId);
		expect(box).toHaveValue("");
		expect(screen.queryByText(SEND_ERROR)).toBeNull();
	});

	it("'Tentar novamente' leaves the focus in the box of the last block, and can fail again", async () => {
		const { user } = setup("player");
		postMessageMock.mockRejectedValueOnce(new ApiError("network"));
		await user.type(screen.getByPlaceholderText(ACTION_PLACEHOLDER), "Encosto na porta.");
		await add(user, "Fala");
		await user.type(screen.getByPlaceholderText(SPEECH_PLACEHOLDER), "Alguém aí?{Enter}");
		const first = await screen.findByRole("alert");

		let reject: (reason: unknown) => void = () => {};
		postMessageMock.mockReturnValueOnce(new Promise((_, r) => (reject = r)));
		await user.click(screen.getByRole("button", { name: "Tentar novamente" }));
		// The line leaves while it sends, so the link that was pressed no longer exists.
		expect(screen.queryByRole("alert")).toBeNull();
		expect(screen.getByRole("textbox", { name: "Fala, bloco 2 de 2" })).toHaveFocus();

		await act(async () => reject(new ApiError("network")));
		// Mounted again, so a screen reader says it again.
		expect(screen.getByRole("alert")).not.toBe(first);
		expect(screen.getByRole("textbox", { name: "Fala, bloco 2 de 2" })).toHaveFocus();
		const calls = postMessageMock.mock.calls;
		expect(calls[1]![1].clientCmdId).toBe(calls[0]![1].clientCmdId);
	});

	it("turns 'Tentar novamente' off without connection", async () => {
		const { store, user } = setup("gm");
		postMessageMock.mockRejectedValueOnce(new ApiError("network"));
		await user.type(screen.getByPlaceholderText(GM_PLACEHOLDER), "Espere.{Enter}");
		await screen.findByRole("alert");
		act(() => {
			store.dispatch(connectionChanged("reconnecting"));
		});
		expect(screen.getByRole("button", { name: "Tentar novamente" })).toBeDisabled();
	});

	it("a failed action sent with a speech is another message: no error left and a new clientCmdId", async () => {
		const { user } = setup("player");
		postMessageMock.mockRejectedValueOnce(new ApiError("network"));
		await user.type(screen.getByPlaceholderText(ACTION_PLACEHOLDER), "Corro!{Enter}");
		expect(await screen.findByText(SEND_ERROR)).toBeInTheDocument();

		await add(user, "Fala");
		await user.type(screen.getByPlaceholderText(SPEECH_PLACEHOLDER), "Socorro!");
		expect(screen.queryByText(SEND_ERROR)).toBeNull();
		postMessageMock.mockResolvedValueOnce({ event: eventFor("speech", "Socorro!") });
		await user.click(sendButton());
		const [first, second] = postMessageMock.mock.calls;
		expect(second![1].blocks).toHaveLength(2);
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

/** A box by its name, which says its place once there are two or more. */
const boxNamed = (name: string) => screen.getByRole<HTMLTextAreaElement>("textbox", { name });
const button = (name: string) => screen.getByRole("button", { name });
const queryButton = (name: string) => screen.queryByRole("button", { name });
const values = () => screen.getAllByRole<HTMLTextAreaElement>("textbox").map((box) => box.value);
/** What the hidden live region says. */
const announced = () => document.querySelector("form [aria-live='polite'].sr-only")?.textContent;
const LIMIT = "Uma mensagem pode ter no máximo 10 blocos.";

/** An action, a speech and another action, written through the screen. */
async function threeBlocks(user: ReturnType<typeof userEvent.setup>) {
	await user.type(screen.getByRole("textbox"), "um");
	await add(user, "Fala");
	await user.type(boxNamed("Fala, bloco 2 de 2"), "dois");
	await add(user, "Ação");
	await user.type(boxNamed("Ação, bloco 3 de 3"), "três");
}

describe("Composer: the type of a block", () => {
	it("one click changes action into speech and back, keeping the text, cursor at its end", async () => {
		const { user } = setup("player");
		const box = screen.getByRole<HTMLTextAreaElement>("textbox");
		await user.type(box, "Quem vem?");
		box.setSelectionRange(0, 0);

		await user.click(button("Ação. Trocar para fala"));
		expect(box).toHaveValue("Quem vem?");
		expect(box).toHaveFocus();
		expect(box.selectionStart).toBe(9);
		expect(box).toHaveAccessibleName(SPEECH_PLACEHOLDER);
		expect(screen.getByText(SPEECH_HELPER)).toBeInTheDocument();

		await user.click(button("Fala. Trocar para ação"));
		expect(box).toHaveAccessibleName(ACTION_PLACEHOLDER);
		expect(box).toHaveFocus();
	});

	it("with three blocks each one has its own, with its place in the name", async () => {
		const { user } = setup("player");
		await threeBlocks(user);
		expect(button("Ação, bloco 1 de 3. Trocar para fala")).toHaveClass("text-feed-action");
		expect(button("Ação, bloco 3 de 3. Trocar para fala")).toBeInTheDocument();
		await user.click(button("Fala, bloco 2 de 3. Trocar para ação"));
		expect(boxNamed("Ação, bloco 2 de 3")).toHaveValue("dois");
		expect(boxNamed("Ação, bloco 2 de 3")).toHaveFocus();
		expect(queryButton("Ação. Trocar para fala")).toBeNull();
	});

	it("says in a tooltip which type it changes to", async () => {
		const { user } = setup("player");
		await user.tab();
		await user.hover(button("Ação. Trocar para fala"));
		expect(await screen.findByRole("tooltip")).toHaveTextContent("Trocar para Fala");
	});
});

describe("Composer: moving a block up", () => {
	it("is offered from the second block on, and only with two or more", async () => {
		const { user } = setup("player");
		expect(screen.queryByRole("button", { name: /para cima/ })).toBeNull();
		await threeBlocks(user);
		expect(screen.getAllByRole("button", { name: /para cima/ })).toHaveLength(2);
		expect(button("Mover fala para cima, bloco 2 de 3")).toBeInTheDocument();
		expect(button("Mover ação para cima, bloco 3 de 3")).toBeInTheDocument();
	});

	it("changes the order, keeps the focus on the button and says the new place", async () => {
		const { user } = setup("player");
		await threeBlocks(user);
		await user.click(button("Mover ação para cima, bloco 3 de 3"));
		expect(values()).toEqual(["um", "três", "dois"]);
		expect(button("Mover ação para cima, bloco 2 de 3")).toHaveFocus();
		expect(announced()).toBe("Bloco movido para a posição 2 de 3.");

		await user.keyboard("{Enter}");
		expect(values()).toEqual(["três", "um", "dois"]);
		// It became the first: there is no button to stay on.
		expect(boxNamed("Ação, bloco 1 de 3")).toHaveFocus();
		expect(announced()).toBe("Bloco movido para a posição 1 de 3.");
	});
});

describe("Composer: removing a block, and 'Desfazer'", () => {
	const undo = () => button("Desfazer remoção");
	const queryUndo = () => queryButton("Desfazer remoção");

	it("is not offered with one block", () => {
		setup("player");
		expect(screen.queryByRole("button", { name: /^Remover/ })).toBeNull();
	});

	it("an empty block goes at once, with nothing to undo", async () => {
		const { user } = setup("player");
		await user.type(screen.getByRole("textbox"), "um");
		await add(user, "Fala");
		await user.click(button("Remover fala, bloco 2 de 2"));
		expect(values()).toEqual(["um"]);
		expect(screen.queryByText("Fala removida.")).toBeNull();
		expect(queryUndo()).toBeNull();
		expect(screen.getByRole("textbox")).toHaveFocus();
	});

	it("a written block says so, with 'Desfazer', and the focus goes to the box before", async () => {
		const { user } = setup("player");
		await threeBlocks(user);
		await user.click(button("Remover fala, bloco 2 de 3"));
		expect(values()).toEqual(["um", "três"]);
		expect(screen.getAllByText("Fala removida.").length).toBeGreaterThan(0);
		expect(announced()).toBe("Fala removida.");
		expect(undo()).toHaveTextContent(/^Desfazer$/);
		expect(boxNamed("Ação, bloco 1 de 2")).toHaveFocus();

		await user.click(undo());
		expect(values()).toEqual(["um", "dois", "três"]);
		expect(boxNamed("Fala, bloco 2 de 3")).toHaveFocus();
		expect(screen.queryByText("Fala removida.")).toBeNull();
		expect(queryUndo()).toBeNull();
	});

	it("removing the first sends the focus to the new first one", async () => {
		const { user } = setup("player");
		await threeBlocks(user);
		await user.click(button("Remover ação, bloco 1 de 3"));
		expect(boxNamed("Fala, bloco 1 de 2")).toHaveFocus();
		expect(screen.getAllByText("Ação removida.").length).toBeGreaterThan(0);
	});

	it("typing and moving keep the line; removing another block replaces it", async () => {
		const { user } = setup("player");
		await threeBlocks(user);
		await user.click(button("Remover fala, bloco 2 de 3"));
		await user.type(boxNamed("Ação, bloco 1 de 2"), "!");
		await user.click(button("Mover ação para cima, bloco 2 de 2"));
		expect(undo()).toBeInTheDocument();
		await user.click(button("Remover ação, bloco 2 de 2"));
		await user.click(undo());
		expect(values()).toEqual(["três", "um!"]);
	});

	it("adding a block ends it", async () => {
		const { user } = setup("player");
		await threeBlocks(user);
		await user.click(button("Remover fala, bloco 2 de 3"));
		await add(user, "Fala");
		expect(queryUndo()).toBeNull();
		expect(screen.queryByText("Fala removida.")).toBeNull();
	});

	it("sending ends it", async () => {
		const { user } = setup("player");
		postMessageMock.mockResolvedValue({ event: eventFor("action", "um") });
		await threeBlocks(user);
		await user.click(button("Remover fala, bloco 2 de 3"));
		await user.click(sendButton());
		expect(queryUndo()).toBeNull();
		expect(screen.queryByText("Fala removida.")).toBeNull();
		expect(postMessageMock.mock.calls[0]![1].blocks).toHaveLength(2);
	});
});

describe("Composer: Backspace in an empty box", () => {
	it("removes it and puts the cursor at the end of the one before", async () => {
		const { user } = setup("player");
		await user.type(screen.getByRole("textbox"), "um");
		await add(user, "Fala");
		boxNamed("Ação, bloco 1 de 2").setSelectionRange(0, 0);
		await user.keyboard("{Backspace}");
		const box = screen.getByRole<HTMLTextAreaElement>("textbox");
		expect(box).toHaveValue("um");
		expect(box).toHaveFocus();
		expect(box.selectionStart).toBe(2);
	});

	it("a key held down erases the text and stops there", async () => {
		const { user } = setup("player");
		await user.type(screen.getByRole("textbox"), "um");
		await add(user, "Fala");
		fireEvent.keyDown(boxNamed("Fala, bloco 2 de 2"), { key: "Backspace", repeat: true });
		expect(screen.getAllByRole("textbox")).toHaveLength(2);
	});

	it("does nothing in the only box", async () => {
		const { user } = setup("player");
		const box = screen.getByRole("textbox");
		await user.click(box);
		await user.keyboard("{Backspace}");
		expect(screen.getByRole("textbox")).toBe(box);
	});
});

describe("Composer: the '+' at its limit and on the keyboard", () => {
	/** Ten blocks: nine written, and the last one as asked. */
	function fillTen(store: AppStore, last: string) {
		const blocks = Array.from({ length: 10 }, (_, i) => ({
			id: `b${i}`,
			type: "action" as const,
			text: i === 9 ? last : `${i}`,
		}));
		act(() => {
			store.dispatch(draftChanged({ tableId: TABLE_ID, channel: "story", blocks, removed: null }));
		});
	}

	it("with an empty last block only changes its type", async () => {
		const { user } = setup("player");
		await user.type(screen.getByRole("textbox"), "um");
		await add(user, "Fala");
		const last = boxNamed("Fala, bloco 2 de 2");
		await add(user, "Ação");
		expect(screen.getAllByRole("textbox")).toHaveLength(2);
		expect(boxNamed("Ação, bloco 2 de 2")).toBe(last);
		expect(last).toHaveFocus();
	});

	it("at ten blocks with the last written it is off, focusable, and says why", async () => {
		const { store, user } = setup("player");
		fillTen(store, "nono");
		const plus = addButton();
		expect(plus).toHaveAttribute("aria-disabled", "true");
		expect(plus).toHaveClass("opacity-50");
		expect(plus).toBeEnabled();
		expect(screen.getByText(LIMIT)).toBeInTheDocument();
		expect(screen.queryByText("Enter envia · Shift+Enter pula linha")).toBeNull();
		act(() => plus.focus());
		expect(plus).toHaveFocus();
		await user.keyboard("{Enter}");
		await user.click(plus);
		expect(screen.queryByRole("menu")).toBeNull();
		expect(screen.getAllByRole("textbox")).toHaveLength(10);
	});

	it("at ten blocks with an empty last one it stays on", async () => {
		const { store, user } = setup("player");
		fillTen(store, "");
		expect(addButton()).not.toHaveAttribute("aria-disabled");
		expect(screen.queryByText(LIMIT)).toBeNull();
		await add(user, "Fala");
		expect(screen.getAllByRole("textbox")).toHaveLength(10);
		expect(boxNamed("Fala, bloco 10 de 10")).toHaveFocus();
	});

	/** From an action, without the mouse: Tab to the "+" and open its menu. */
	async function openByKeyboard(user: ReturnType<typeof userEvent.setup>) {
		await user.type(screen.getByRole("textbox"), "um");
		await user.tab();
		expect(addButton()).toHaveFocus();
		await user.keyboard("{Enter}");
		return screen.findByRole("menu");
	}

	it.each([
		["the arrows and Enter", "{ArrowDown}{Enter}"],
		["F and Enter", "f{Enter}"],
	])("chooses with %s", async (_, keys) => {
		const { user } = setup("player");
		const menu = await openByKeyboard(user);
		expect(
			within(menu)
				.getAllByRole("menuitem")
				.map((item) => item.textContent),
		).toEqual(["Ação", "Fala"]);
		await user.keyboard(keys);
		expect(boxNamed("Fala, bloco 2 de 2")).toHaveFocus();
		expect(postMessageMock).not.toHaveBeenCalled();
	});

	it("typing while the Enter that chose is still down never sends", async () => {
		const { user } = setup("player");
		await openByKeyboard(user);
		await user.keyboard("{ArrowDown}{Enter>}");
		const box = boxNamed("Fala, bloco 2 de 2");
		expect(box).toHaveFocus();
		fireEvent.keyDown(box, { key: "Enter", repeat: true });
		await user.keyboard("oi{/Enter}");
		expect(box).toHaveValue("oi");
		expect(postMessageMock).not.toHaveBeenCalled();
	});

	it("Esc gives the focus back to the '+'", async () => {
		const { user } = setup("player");
		await openByKeyboard(user);
		await user.keyboard("{Escape}");
		expect(screen.queryByRole("menu")).toBeNull();
		await waitFor(() => expect(addButton()).toHaveFocus());
		expect(screen.getAllByRole("textbox")).toHaveLength(1);
	});

	it("so does a click outside, even after an item was chosen before", async () => {
		const { user } = setup("player");
		await user.type(screen.getByRole("textbox"), "um");
		await add(user, "Fala");
		await user.click(addButton());
		await screen.findByRole("menu");
		fireEvent.pointerDown(document.body, { button: 0 });
		fireEvent.pointerUp(document.body, { button: 0 });
		await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
		await waitFor(() => expect(addButton()).toHaveFocus());
	});
});

describe("Composer: one counter for the whole message (FEED-10, D-03)", () => {
	const half = "a".repeat(4000);

	/** An action and a speech, with these texts set at once. */
	async function two(user: ReturnType<typeof userEvent.setup>, first: string, second: string) {
		fill(screen.getByRole("textbox"), first);
		await add(user, "Fala");
		fill(boxNamed("Fala, bloco 2 de 2"), second);
	}

	it("sums the blocks as the core counts them, and sends at exactly 8.000", async () => {
		const { user } = setup("player");
		postMessageMock.mockResolvedValue({ event: eventFor("action", "a") });
		await two(user, half, half);
		expect(messageCounter([half, half]).count).toBe(8000);
		expect(screen.getByText("8.000 / 8.000")).toBeInTheDocument();
		expect(sendButton()).toBeEnabled();
		await user.click(sendButton());
		expect(postMessageMock.mock.calls[0]![1].blocks).toHaveLength(2);
	});

	it("one more turns it red, 'Enviar' off and every box with text invalid, not the empty one", async () => {
		const { user } = setup("player");
		await two(user, half, `${half}a`);
		await add(user, "Ação");
		const counter = screen.getByText("8.001 / 8.000 · 1 acima do limite");
		expect(counter).toHaveClass("text-destructive", "max-sm:basis-full");
		expect(sendButton()).toBeDisabled();
		expect(boxNamed("Ação, bloco 1 de 3")).toHaveAttribute("aria-invalid", "true");
		expect(boxNamed("Fala, bloco 2 de 3")).toHaveAttribute("aria-invalid", "true");
		expect(boxNamed("Ação, bloco 3 de 3")).not.toHaveAttribute("aria-invalid");
	});
});

describe("Composer: states of the blocks", () => {
	it("with an unknown role has no type, no '+' and no sentence about it", () => {
		render(
			<Provider store={makeStore()}>
				<TooltipProvider>
					<Composer tableId={TABLE_ID} />
				</TooltipProvider>
			</Provider>,
		);
		expect(queryAddButton()).toBeNull();
		expect(screen.queryByRole("button", { name: /Trocar para/ })).toBeNull();
		expect(screen.queryByText(/Use \+ para adicionar/)).toBeNull();
		expect(screen.getByRole("textbox")).toBeDisabled();
	});

	it("with the role known and the table opening, the type and the '+' are off", () => {
		setup("player", "connecting");
		expect(addButton()).toBeDisabled();
		expect(button("Ação. Trocar para fala")).toBeDisabled();
	});

	/** Every control that changes what is being sent. */
	const controls = () => [
		button("Ação, bloco 1 de 2. Trocar para fala"),
		button("Mover fala para cima, bloco 2 de 2"),
		button("Remover ação, bloco 1 de 2"),
		addButton(),
		screen.getByRole("button", { name: /^Para quem vai a mensagem/ }),
		button("Voltar para Todos"),
	];

	async function whisperOfTwo(user: ReturnType<typeof userEvent.setup>) {
		await user.click(screen.getByRole("button", { name: /^Para quem vai a mensagem/ }));
		await user.click(screen.getByRole("checkbox", { name: /Bea/ }));
		await user.keyboard("{Escape}");
		await user.type(screen.getByRole("textbox"), "um");
		await add(user, "Fala");
		await user.type(boxNamed("Fala, bloco 2 de 2"), "dois");
	}

	it("while sending, the boxes are read only and every control is off, 'Para:' too", async () => {
		const { user } = setup("player");
		postMessageMock.mockReturnValue(new Promise(() => {}));
		await whisperOfTwo(user);
		await user.keyboard("{Enter}");
		for (const box of screen.getAllByRole("textbox")) expect(box).toHaveAttribute("readonly");
		for (const control of controls()) expect(control).toBeDisabled();
		fireEvent.keyDown(boxNamed("Fala, bloco 2 de 2"), { key: "Backspace" });
		expect(screen.getAllByRole("textbox")).toHaveLength(2);
	});

	it("without connection only 'Enviar' is off", async () => {
		const { store, user } = setup("player");
		await whisperOfTwo(user);
		act(() => void store.dispatch(connectionChanged("reconnecting")));
		expect(screen.getByRole("button", { name: "Enviar sussurro" })).toBeDisabled();
		for (const control of controls()) expect(control).toBeEnabled();
		for (const box of screen.getAllByRole("textbox")) expect(box).not.toHaveAttribute("readonly");
		expect(screen.getByText("Sem conexão. Seu texto fica guardado aqui.")).toBeInTheDocument();
	});

	it("Enter in any block sends the whole message; Shift+Enter and IME Enter do not", async () => {
		const { user } = setup("player");
		postMessageMock.mockResolvedValue({ event: eventFor("action", "um") });
		await user.type(screen.getByRole("textbox"), "um");
		await add(user, "Fala");
		await user.type(boxNamed("Fala, bloco 2 de 2"), "dois");
		const first = boxNamed("Ação, bloco 1 de 2");
		await user.type(first, "{Shift>}{Enter}{/Shift}mais");
		expect(first).toHaveValue("um\nmais");
		fireEvent.keyDown(first, { key: "Enter", isComposing: true });
		expect(postMessageMock).not.toHaveBeenCalled();

		await user.type(first, "{Enter}");
		expect(postMessageMock.mock.calls[0]![1].blocks).toEqual([
			{ type: "action", text: "um\nmais" },
			{ type: "speech", text: "dois" },
		]);
	});
});

describe("Composer: many blocks and a narrow screen", () => {
	const blocksArea = () => document.querySelector("textarea")!.parentElement!.parentElement!;

	it("with two or more, only the area of the blocks scrolls, and it is a named group", async () => {
		const { user } = setup("player");
		expect(screen.queryByRole("group", { name: "Blocos da mensagem" })).toBeNull();
		expect(screen.getByRole("textbox")).toHaveClass("overflow-y-auto");
		const area = blocksArea();
		expect(area).not.toHaveClass("overflow-y-auto");

		await add(user, "Fala");
		await user.type(screen.getByRole("textbox"), "um");
		await add(user, "Ação");
		expect(screen.getByRole("group", { name: "Blocos da mensagem" })).toBe(blocksArea());
		expect(blocksArea()).toBe(area);
		expect(area).toHaveClass("max-h-[min(384px,50dvh)]", "overflow-y-auto");
		for (const box of screen.getAllByRole("textbox")) {
			expect(box).not.toHaveClass("overflow-y-auto");
		}
	});

	/** Whether `second` comes after `first` in the DOM, which is also the order on screen. */
	const follows = (first: Element, second: Element) =>
		Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

	it("puts '+', 'Enviar', the error, the '+' sentence and the keyboard hint in that order", async () => {
		const { user } = setup("player");
		postMessageMock.mockRejectedValue(new ApiError("network"));
		await user.type(screen.getByRole("textbox"), "um{Enter}");
		const error = await screen.findByText(SEND_ERROR);
		const [wide, narrow] = screen.getAllByText(HELPER);
		const hint = screen.getByText("Enter envia · Shift+Enter pula linha");
		const order = [addButton(), sendButton(), error, narrow!, hint];
		order.slice(1).forEach((element, i) => expect(follows(order[i]!, element)).toBe(true));
		expect(wide).toHaveClass("max-sm:hidden");
		expect(narrow).toHaveClass("sm:hidden");
	});

	it("with a touch pointer the hint is how to answer, in place of the keyboard one, by CSS", () => {
		setup("player");
		expect(screen.getByText("Enter envia · Shift+Enter pula linha")).toHaveClass(
			"pointer-coarse:hidden",
		);
		expect(screen.getByText("Segure uma mensagem para responder.")).toHaveClass(
			"hidden",
			"pointer-coarse:inline",
		);
	});

	it("says the same '+' sentence on a narrow screen for a speech, and none with two blocks", async () => {
		const { user } = setup("player");
		await add(user, "Fala");
		expect(screen.getByText(SPEECH_HELPER)).toHaveClass("max-sm:hidden");
		expect(screen.getByText(HELPER)).toHaveClass("sm:hidden");
		await user.type(screen.getByRole("textbox"), "um");
		await add(user, "Ação");
		expect(screen.queryByText(SPEECH_HELPER)).toBeNull();
		expect(screen.queryByText(HELPER)).toBeNull();
	});

	it("keeps the GM's helper on the line of the destination, at any width", () => {
		setup("gm");
		const helper = screen.getByText("Narre a cena. Fala de NPC vai dentro do texto.");
		expect(helper).not.toHaveClass("max-sm:hidden");
		expect(queryAddButton()).toBeNull();
		expect(screen.queryByText(/Use \+ para adicionar/)).toBeNull();
	});
});
