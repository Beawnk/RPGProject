import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TableEvent } from "@rpg/core";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Composer } from "@/features/composer/Composer";
import { ApiError, postMessage } from "@/services/api";
import { replyStarted, type DraftReply } from "@/store/composerSlice";
import { connectionChanged } from "@/store/connectionSlice";
import { makeStore } from "@/store/store";
import { chaptersUpdated, seatsUpdated, snapshotLoaded } from "@/store/tableSlice";
import {
	makeChapter,
	makeChapterList,
	makeEvent,
	makeSeat,
	makeSeatList,
	makeSnapshot,
} from "@/test/fixtures";
import { describeWhisperAnswers } from "@/test/whisperAnswers";
import { ConversationComposer } from "./ConversationComposer";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, postMessage: vi.fn() };
});

const postMessageMock = vi.mocked(postMessage);
const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const SEND_ERROR = "Não foi possível enviar.";
const ooc = (body: string): TableEvent =>
	makeEvent({ seq: 9, type: "ooc", body, chapterNumber: null });

const ana = makeSeat({ id: "ana", role: "player", displayName: "Ana" });

function setup({ withStory = false } = {}) {
	const store = makeStore();
	// D-08: no session is open, and the Conversa works all the same.
	store.dispatch(
		snapshotLoaded(
			makeSnapshot({
				table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
				seats: makeSeatList([makeSeat(), ana]),
				chapters: makeChapterList([], 0),
			}),
		),
	);
	store.dispatch(connectionChanged("open"));
	render(
		<Provider store={store}>
			<TooltipProvider>
				{withStory && <Composer tableId={TABLE_ID} />}
				<ConversationComposer tableId={TABLE_ID} />
			</TooltipProvider>
		</Provider>,
	);
	return { store, user: userEvent.setup() };
}

const box = () => screen.getByRole("textbox", { name: "Mensagem na Conversa" });
const sendButton = () => screen.getByRole("button", { name: "Enviar na Conversa" });

beforeEach(() => {
	postMessageMock.mockReset();
});

describe("ConversationComposer (UI-SPEC Compositor da Conversa)", () => {
	it("posts to the conversation channel, adds the event and clears the box", async () => {
		const { store, user } = setup();
		const event = ooc("Oi, gente");
		postMessageMock.mockResolvedValue({ event });
		expect(box()).toHaveAttribute("placeholder", "Escreva para a mesa…");
		expect(screen.queryByText("Enter envia · Shift+Enter pula linha")).toBeNull();

		await user.type(box(), "Oi, gente");
		await user.click(sendButton());

		expect(postMessageMock).toHaveBeenCalledWith(TABLE_ID, {
			channel: "conversation",
			blocks: [{ type: "ooc", text: "Oi, gente" }],
			to: [],
			replyTo: null,
			clientCmdId: expect.any(String),
		});
		expect(store.getState().table.feed.conversation?.events).toContainEqual(event);
		expect(box()).toHaveValue("");
		expect(box()).toHaveFocus();
	});

	it("sends on Enter, breaks the line on Shift+Enter and ignores the Enter of an IME", async () => {
		const { user } = setup();
		postMessageMock.mockResolvedValue({ event: ooc("a\nb") });
		await user.type(box(), "a{Shift>}{Enter}{/Shift}b");
		expect(box()).toHaveValue("a\nb");
		fireEvent.keyDown(box(), { key: "Enter", isComposing: true });
		expect(postMessageMock).not.toHaveBeenCalled();
		await user.type(box(), "{Enter}");
		expect(postMessageMock).toHaveBeenCalledTimes(1);
	});

	it("waits with three dots over the hidden icon, named 'Enviando…', at 36 × 36", async () => {
		const { user } = setup();
		let resolve: (value: { event: TableEvent }) => void = () => {};
		postMessageMock.mockReturnValue(new Promise((r) => (resolve = r)));
		const button = sendButton();
		expect(button).toHaveAttribute("data-size", "icon");
		expect(button).not.toHaveClass("size-11");
		await user.type(box(), "oi{Enter}");

		expect(screen.getByRole("button", { name: "Enviando…" })).toBe(button);
		expect(button).toHaveAttribute("aria-busy", "true");
		expect(button).toBeDisabled();
		expect(button).toHaveClass("disabled:opacity-100");
		expect(button.querySelector(".lucide-send")).toHaveClass("invisible");
		expect(button.querySelector('[data-slot="loading-dots"]')).toHaveAttribute(
			"viewBox",
			"0 0 24 16",
		);
		expect(box()).toHaveAttribute("readonly");

		await act(async () => resolve({ event: ooc("oi") }));
		expect(sendButton()).toBe(button);
		expect(button.querySelector('[data-slot="loading-dots"]')).toBeNull();
	});

	it("a failed send keeps the text and 'Tentar novamente' sends the same clientCmdId", async () => {
		const { user } = setup();
		postMessageMock.mockRejectedValueOnce(new ApiError("network"));
		await user.type(box(), "Não se perca.{Enter}");
		expect((await screen.findByRole("alert")).textContent).toBe(SEND_ERROR);
		expect(box()).toHaveValue("Não se perca.");

		let resolve: (value: { event: TableEvent }) => void = () => {};
		postMessageMock.mockReturnValueOnce(new Promise((r) => (resolve = r)));
		await user.click(screen.getByRole("button", { name: "Tentar novamente" }));
		expect(box()).toHaveFocus();
		const [first, second] = postMessageMock.mock.calls;
		expect(second![1].clientCmdId).toBe(first![1].clientCmdId);

		await act(async () => resolve({ event: ooc("Não se perca.") }));
		expect(box()).toHaveValue("");
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("changed text after a failure is a new message, with a new clientCmdId", async () => {
		const { user } = setup();
		postMessageMock.mockRejectedValueOnce(new ApiError("network"));
		await user.type(box(), "um{Enter}");
		await screen.findByRole("alert");
		await user.type(box(), " dois");
		expect(screen.queryByRole("alert")).toBeNull();
		postMessageMock.mockResolvedValueOnce({ event: ooc("um dois") });
		await user.type(box(), "{Enter}");
		const [first, second] = postMessageMock.mock.calls;
		expect(second![1].clientCmdId).not.toBe(first![1].clientCmdId);
	});

	it("shows the counter near the limit and refuses to send above it", () => {
		setup();
		fireEvent.change(box(), { target: { value: "a".repeat(8100) } });
		expect(screen.getByText("8.100 / 8.000 · 100 acima do limite")).toBeInTheDocument();
		expect(box()).toHaveAttribute("aria-invalid", "true");
		expect(sendButton()).toBeDisabled();
	});

	it("without connection the text stays and the button turns off", async () => {
		const { store, user } = setup();
		await user.type(box(), "guardado");
		act(() => {
			store.dispatch(connectionChanged("reconnecting"));
		});
		expect(sendButton()).toBeDisabled();
		expect(box()).toHaveValue("guardado");
	});

	it("a slow answer never pulls the focus out of the story's box", async () => {
		const { user } = setup({ withStory: true });
		let resolve: (value: { event: TableEvent }) => void = () => {};
		postMessageMock.mockReturnValue(new Promise((r) => (resolve = r)));
		await user.type(box(), "oi{Enter}");
		const storyBox = screen.getByRole("textbox", { name: "Narre o que acontece…" });
		await user.click(storyBox);
		await act(async () => resolve({ event: ooc("oi") }));
		expect(storyBox).toHaveFocus();
		expect(box()).toHaveValue("");
	});
});

describe("ConversationComposer answering a message (FEED-11)", () => {
	const reader = { seats: [makeSeat(), ana], mySeatId: "gm" };
	const reply = (seq: number, chapterNumber: number | null, excerpt: string): DraftReply => ({
		original: { seq, seatId: "ana", audience: { kind: "table" }, chapterNumber },
		excerpt,
		textSeq: seq,
	});
	const cancels = () => screen.queryAllByRole("button", { name: "Cancelar resposta" });
	const bands = () => cancels().map((cancel) => cancel.parentElement!.textContent);
	const OF_ANA = "Respondendo a AnaQue horas?";

	function setupAnswering(options?: Parameters<typeof setup>[0]) {
		const view = setup(options);
		const answer = { tableId: TABLE_ID, channel: "conversation" as const };
		act(() => {
			view.store.dispatch(replyStarted({ ...answer, reply: reply(3, null, "Que horas?"), reader }));
		});
		return view;
	}

	it("sends the reference; the X and Esc cancel and keep the text", async () => {
		const { store, user } = setupAnswering();
		expect(bands()).toEqual([OF_ANA]);
		await user.type(box(), "Às oito.");
		await user.keyboard("{Escape}");
		expect(bands()).toEqual([]);
		expect(box()).toHaveValue("Às oito.");
		expect(box()).toHaveFocus();
		expect(box()).not.toHaveAttribute("data-owns-escape");

		const key = { tableId: TABLE_ID, channel: "conversation" as const };
		act(
			() =>
				void store.dispatch(replyStarted({ ...key, reply: reply(3, null, "Que horas?"), reader })),
		);
		await user.click(cancels()[0]!);
		expect(box()).toHaveValue("Às oito.");
		expect(box()).toHaveFocus();

		act(
			() =>
				void store.dispatch(replyStarted({ ...key, reply: reply(3, null, "Que horas?"), reader })),
		);
		postMessageMock.mockResolvedValue({ event: ooc("Às oito.") });
		await user.keyboard("{Enter}");
		expect(postMessageMock.mock.calls[0]![1]).toMatchObject({ replyTo: 3 });
		expect(bands()).toEqual([]);
	});

	it("while it sends the X is off and Esc leaves the band; the story's composer goes on", async () => {
		const { store, user } = setupAnswering({ withStory: true });
		act(() => {
			const chapters = makeChapterList([makeChapter()], 1);
			store.dispatch(chaptersUpdated({ tableId: TABLE_ID, chapters }));
			const inStory = { tableId: TABLE_ID, channel: "story" as const };
			store.dispatch(replyStarted({ ...inStory, reply: reply(8, 1, "Oi?"), reader }));
		});
		let reject: (reason: unknown) => void = () => {};
		postMessageMock.mockReturnValue(new Promise((_, r) => (reject = r)));
		await user.type(box(), "Às oito.{Enter}");
		const [ofStory, ofConversation] = cancels();
		expect(ofConversation).toBeDisabled();
		await user.keyboard("{Escape}");
		expect(bands()).toEqual(["Respondendo a AnaOi?", OF_ANA]);
		// It still answers to Esc, so the Sheet around it does not close either.
		expect(box()).toHaveAttribute("data-owns-escape");

		expect(ofStory).toBeEnabled();
		await user.click(ofStory!);
		expect(bands()).toEqual([OF_ANA]);

		await act(async () => reject(new ApiError("network")));
		expect(bands()).toEqual([OF_ANA]);
		await user.click(cancels()[0]!);
		expect(bands()).toEqual([]);
	});

	it("refused by the server: the sentence below the box and the button off, until it is cancelled", async () => {
		const { user } = setupAnswering();
		postMessageMock.mockRejectedValueOnce(new ApiError("reply_unavailable"));
		await user.type(box(), "Às oito.{Enter}");
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Esta mensagem não aceita mais resposta. Cancele a resposta para enviar só o texto.",
		);
		expect(sendButton()).toBeDisabled();
		await user.type(box(), "{Escape}");
		expect(screen.queryByRole("alert")).toBeNull();
		expect(box()).toHaveValue("Às oito.");
		expect(sendButton()).toBeEnabled();
	});

	it("no session open is no reason to refuse an answer here", async () => {
		const { user } = setupAnswering();
		await user.type(box(), "Às oito.");
		expect(screen.queryByRole("alert")).toBeNull();
		expect(sendButton()).toBeEnabled();
	});
});

describeWhisperAnswers({
	channel: "conversation",
	Composer: ConversationComposer,
	box: "Mensagem na Conversa",
});

describe("ConversationComposer whispering (FEED-04, D-07)", () => {
	const recipients = (composer: HTMLElement) =>
		within(composer).getByRole("button", { name: /^Para quem vai a mensagem: / });
	const form = () => box().closest("form")!;

	async function chooseAna(user: ReturnType<typeof userEvent.setup>) {
		await user.click(recipients(form()));
		await user.click(screen.getByRole("checkbox", { name: "Ana" }));
		await user.keyboard("{Escape}");
	}

	it("sends the whisper, keeps the destination and leaves the story's at 'Todos'", async () => {
		const { user } = setup({ withStory: true });
		await chooseAna(user);
		expect(box()).toHaveClass("border-dashed");
		expect(box()).toHaveAccessibleDescription("Sussurro: só os selecionados veem.");
		postMessageMock.mockResolvedValue({ event: ooc("psiu") });
		await user.type(box(), "psiu");
		await user.click(within(form()).getByRole("button", { name: "Enviar sussurro" }));
		expect(postMessageMock.mock.calls[0]![1]).toMatchObject({
			channel: "conversation",
			to: ["ana"],
		});
		expect(recipients(form())).toHaveTextContent(/^Para: Ana$/);
		const story = screen.getByRole("textbox", { name: "Narre o que acontece…" }).closest("form")!;
		expect(recipients(story)).toHaveTextContent(/^Para: Todos$/);
	});

	it("is blocked, and says why, when the only recipient left", async () => {
		const { store, user } = setup();
		await chooseAna(user);
		await user.type(box(), "segredo");
		act(() => {
			const left = makeSeatList([makeSeat(), { ...ana, status: "inactive" }], 2);
			store.dispatch(seatsUpdated({ tableId: TABLE_ID, seats: left }));
		});
		expect(recipients(form())).toHaveTextContent(/^Para: escolha alguém$/);
		expect(screen.getByRole("alert")).toHaveTextContent(
			"Ana não está mais na mesa. Escolha para quem vai o sussurro ou volte para Todos.",
		);
		await user.type(box(), "{Enter}");
		expect(postMessageMock).not.toHaveBeenCalled();
	});
});
