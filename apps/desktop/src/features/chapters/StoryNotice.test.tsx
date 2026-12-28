import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Chapter } from "@rpg/core";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, getChapterPage, postMessage, reopenChapter } from "@/services/api";
import { makeStore } from "@/store/store";
import { useAppSelector } from "@/store/hooks";
import { chaptersUpdated, showChapter, snapshotLoaded } from "@/store/tableSlice";
import { makeChapter, makeChapterList, makeEvent, makePage, makeSnapshot } from "@/test/fixtures";
import { storyNotice } from "./labels";
import { StoryNotice } from "./StoryNotice";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, postMessage: vi.fn(), reopenChapter: vi.fn(), getChapterPage: vi.fn() };
});

const postMessageMock = vi.mocked(postMessage);
const reopenChapterMock = vi.mocked(reopenChapter);
const getChapterPageMock = vi.mocked(getChapterPage);

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const closed = [
	makeChapter({ number: 1, closedAt: 2 }),
	makeChapter({ number: 2, openedAt: 3, closedAt: 4 }),
];
const open3 = makeChapter({ number: 3, openedAt: 5 });
const reopened = [closed[0]!, { ...closed[1]!, closedAt: null }];

/** The footer as the table screen draws it: the notice, or nothing while a session is open. */
function Footer({
	role,
	onOpenChapter,
	onShowChapter = () => {},
}: {
	role: "gm" | "player";
	onOpenChapter: () => void;
	onShowChapter?: (number: number) => void;
}) {
	const { chapters, viewedChapter } = useAppSelector((state) => state.table.feed);
	const notice = storyNotice({ chapters, viewedChapter, role });
	return (
		notice && (
			<StoryNotice
				tableId={TABLE_ID}
				notice={notice}
				onOpenChapter={onOpenChapter}
				onShowChapter={onShowChapter}
			/>
		)
	);
}

function setup(role: "gm" | "player", chapters: Chapter[], onOpenChapter = vi.fn()) {
	const store = makeStore();
	store.dispatch(snapshotLoaded(makeSnapshot({ chapters: makeChapterList(chapters, 4) })));
	render(
		<Provider store={store}>
			<Footer role={role} onOpenChapter={onOpenChapter} />
		</Provider>,
	);
	return { store, user: userEvent.setup(), onOpenChapter };
}

const buttons = () => screen.queryAllByRole("button").map((button) => button.textContent);

beforeEach(() => {
	postMessageMock.mockReset();
	reopenChapterMock.mockReset();
	getChapterPageMock.mockReset();
});

describe("StoryNotice (Phase 2 D-15, UI-SPEC 'Compositor da história fora de uma sessão aberta')", () => {
	it("GM, no session: tells them the story starts when they open Sessão 1, no buttons", () => {
		setup("gm", []);
		expect(screen.getByText("A história começa quando você abrir a Sessão 1.")).toBeInTheDocument();
		expect(buttons()).toEqual([]);
	});

	it("player, no session: points to the GM and the Conversa", () => {
		setup("player", []);
		expect(
			screen.getByText(
				"A história começa quando o mestre abrir a Sessão 1. Enquanto isso, use a Conversa.",
			),
		).toBeInTheDocument();
		expect(buttons()).toEqual([]);
	});

	it("GM, last session closed: says so and offers 'Abrir Sessão {n+1}', which opens D4", async () => {
		const { user, onOpenChapter } = setup("gm", closed);
		expect(
			screen.getByText("A Sessão 2 foi encerrada. Abra a próxima para o grupo voltar a escrever."),
		).toBeInTheDocument();
		expect(buttons()).toEqual(["Abrir Sessão 3", "Reabrir Sessão 2"]);
		await user.click(screen.getByRole("button", { name: "Abrir Sessão 3" }));
		expect(onOpenChapter).toHaveBeenCalledTimes(1);
	});

	it("player, last session closed: says the story continues when the GM opens the next one", () => {
		setup("player", closed);
		expect(
			screen.getByText(
				"A Sessão 2 foi encerrada. A história continua quando o mestre abrir a próxima. Enquanto isso, use a Conversa.",
			),
		).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /Sessão/ })).toBeNull();
	});
});

describe("'Ir para a Sessão {n}' (FEED-06, Phase 2 D-13)", () => {
	it.each(["gm", "player"] as const)(
		"whoever reads an old session is one click from the open one (%s)",
		async (role) => {
			const store = makeStore();
			store.dispatch(
				snapshotLoaded(makeSnapshot({ chapters: makeChapterList([...closed, open3], 5) })),
			);
			store.dispatch(showChapter.pending("request", { tableId: TABLE_ID, number: 1 }));
			const onShowChapter = vi.fn();
			render(
				<Provider store={store}>
					<Footer role={role} onOpenChapter={() => {}} onShowChapter={onShowChapter} />
				</Provider>,
			);
			expect(screen.getByText("Você está lendo a Sessão 1, já encerrada.")).toBeInTheDocument();
			expect(buttons()).toEqual(["Ir para a Sessão 3"]);
			await userEvent.setup().click(screen.getByRole("button", { name: "Ir para a Sessão 3" }));
			expect(onShowChapter).toHaveBeenCalledExactlyOnceWith(3);
		},
	);
});

describe("'Reabrir Sessão {n}' (Phase 2 D-16)", () => {
	it("reopens the last closed session at the first click, with no confirmation", async () => {
		reopenChapterMock.mockResolvedValue(makeChapterList(reopened, 5));
		const { store, user } = setup("gm", closed);
		await user.click(screen.getByRole("button", { name: "Reabrir Sessão 2" }));
		expect(reopenChapterMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 2);
		await waitFor(() => expect(store.getState().table.feed.chapters).toEqual(reopened));
	});

	it.each([
		["goes to the end of the session when more of it was still to read (IN-02)", true, 1],
		["stays where it is when the end is already on screen", false, 0],
	])("%s", async (_what, hasMoreAfter, reads) => {
		reopenChapterMock.mockResolvedValue(makeChapterList(reopened, 5));
		getChapterPageMock.mockResolvedValue(makePage([makeEvent({ seq: 90, chapterNumber: 2 })]));
		const { store, user } = setup("gm", closed);
		const arg = { tableId: TABLE_ID, number: 2 };
		const first = makePage([makeEvent({ seq: 3, chapterNumber: 2 })], { hasMoreAfter });
		act(() => {
			store.dispatch(showChapter.pending("request", arg));
			store.dispatch(showChapter.fulfilled(first, "request", arg));
		});
		await user.click(screen.getByRole("button", { name: "Reabrir Sessão 2" }));
		await waitFor(() => expect(store.getState().table.feed.chapters).toEqual(reopened));
		expect(getChapterPageMock).toHaveBeenCalledTimes(reads);
		const seqs = store.getState().table.feed.story?.events.map((event) => event.seq);
		expect(seqs).toEqual([reads === 1 ? 90 : 3]);
	});

	it("shows its error above the button, and 'Tentar novamente' tries again", async () => {
		reopenChapterMock.mockRejectedValueOnce(new ApiError("network"));
		reopenChapterMock.mockResolvedValueOnce(makeChapterList(reopened, 5));
		const { store, user } = setup("gm", closed);
		await user.click(screen.getByRole("button", { name: "Reabrir Sessão 2" }));
		const alert = await screen.findByRole("alert");
		expect(alert.textContent).toBe("Não foi possível mudar a sessão.");
		const button = screen.getByRole("button", { name: "Reabrir Sessão 2" });
		expect(alert.compareDocumentPosition(button)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
		expect(button).toBeEnabled();

		await user.click(screen.getByRole("button", { name: "Tentar novamente" }));
		await waitFor(() => expect(store.getState().table.feed.chapters).toEqual(reopened));
		expect(screen.queryByRole("alert")).toBeNull();
	});
});

describe("'Pedir a próxima sessão' (FEED-06, FEED-03)", () => {
	const ASK = "Pedir a próxima sessão";
	const ASK_ERROR = "Não foi possível enviar o pedido. Tente de novo.";
	const sentence = "Estou disponível para jogar. Mestre, pode abrir a próxima sessão?";
	const event = makeEvent({ seq: 9, type: "ooc", body: sentence, chapterNumber: null });
	const ask = () => screen.getByRole("button", { name: ASK });
	const push = (store: ReturnType<typeof setup>["store"], chapters: Chapter[], revision: number) =>
		act(() => {
			store.dispatch(
				chaptersUpdated({ tableId: TABLE_ID, chapters: makeChapterList(chapters, revision) }),
			);
		});

	it("is only for a player whose last session closed: never the GM, never without a session", () => {
		setup("gm", closed);
		expect(screen.queryByRole("button", { name: ASK })).toBeNull();
	});

	it("does not exist in a table with no session at all", () => {
		setup("player", []);
		expect(screen.queryByRole("button", { name: ASK })).toBeNull();
	});

	it("one click posts the sentence once to the Conversa, for everybody; without a click, nothing", async () => {
		postMessageMock.mockResolvedValue({ event });
		const { store, user } = setup("player", closed);
		// Nothing goes out in the person's name by itself: not on screen, not on a new list.
		push(store, closed, 5);
		expect(postMessageMock).not.toHaveBeenCalled();

		await user.click(ask());
		const sent = await screen.findByRole("button", { name: "Pedido enviado" });
		expect(sent).toBeDisabled();
		await user.click(sent);
		push(store, closed, 6);
		expect(postMessageMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, {
			channel: "conversation",
			blocks: [{ type: "ooc", text: sentence }],
			to: [],
			replyTo: null,
			clientCmdId: expect.stringMatching(/^[A-Za-z0-9_-]{16,64}$/),
		});
		expect(store.getState().table.feed.conversation?.events).toContainEqual(event);
	});

	it("is off with 'Enviando…' during the request, so a second click sends nothing", async () => {
		postMessageMock.mockReturnValue(new Promise(() => {}));
		const { user } = setup("player", closed);
		await user.dblClick(ask());
		const sending = screen.getByRole("button", { name: "Enviando…" });
		expect(sending).toBeDisabled();
		expect(postMessageMock).toHaveBeenCalledTimes(1);
	});

	it("a failure shows its error and is never repeated alone; the next click uses the same id", async () => {
		postMessageMock.mockRejectedValueOnce(new ApiError("network"));
		postMessageMock.mockResolvedValueOnce({ event });
		const { store, user } = setup("player", closed);
		await user.click(ask());
		expect(await screen.findByRole("alert")).toHaveTextContent(ASK_ERROR);
		push(store, closed, 5);
		expect(postMessageMock).toHaveBeenCalledTimes(1);

		await user.click(ask());
		expect(await screen.findByRole("button", { name: "Pedido enviado" })).toBeDisabled();
		expect(screen.queryByRole("alert")).toBeNull();
		const [first, second] = postMessageMock.mock.calls;
		expect(second![1]).toEqual(first![1]);
	});

	it("leaving the table and coming back keeps 'Pedido enviado'", async () => {
		postMessageMock.mockResolvedValue({ event });
		const { store, user } = setup("player", closed);
		await user.click(ask());
		await screen.findByRole("button", { name: "Pedido enviado" });
		render(
			<Provider store={store}>
				<Footer role="player" onOpenChapter={() => {}} />
			</Provider>,
		);
		expect(screen.getAllByRole("button", { name: "Pedido enviado" })).toHaveLength(2);
	});

	const third = makeChapter({ number: 3, openedAt: 20, closedAt: 21 });
	it.each([
		[
			"the same session was reopened and closed again",
			[closed[0]!, { ...closed[1]!, closedAt: 9 }],
		],
		["another session opened and closed", [...closed, third]],
	])("can be asked again after %s, as another message", async (_, chapters) => {
		postMessageMock.mockResolvedValue({ event });
		const { store, user } = setup("player", closed);
		await user.click(ask());
		await screen.findByRole("button", { name: "Pedido enviado" });
		// One list with both changes, as the catch-up brings it.
		push(store, chapters, 6);
		await user.click(ask());
		await screen.findByRole("button", { name: "Pedido enviado" });
		const [first, second] = postMessageMock.mock.calls;
		expect(second![1].clientCmdId).not.toBe(first![1].clientCmdId);
	});
});
