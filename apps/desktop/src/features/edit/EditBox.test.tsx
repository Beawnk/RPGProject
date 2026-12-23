import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PostedMessage, Seat, TableEvent } from "@rpg/core";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FeedList } from "@/features/feed/FeedList";
import { ApiError, editMessage } from "@/services/api";
import { connectionChanged } from "@/store/connectionSlice";
import { makeStore } from "@/store/store";
import { eventsReceived, snapshotLoaded } from "@/store/tableSlice";
import { makeEdit, makeEvent, makeSeat, makeSeatList, makeSnapshot } from "@/test/fixtures";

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

const SAVE_ERROR = "Não foi possível salvar a edição. Seu texto continua aqui.";
const seats: Seat[] = [
	makeSeat(),
	makeSeat({ id: "ana", role: "player", displayName: "Ana", joinedAt: 2 }),
	makeSeat({ id: "bia", role: "player", displayName: "Bia", joinedAt: 3 }),
];
const NOW = Date.now();
const said = (seq: number, body: string, overrides: Partial<TableEvent> = {}) =>
	makeEvent({ seq, type: "action", seatId: "ana", body, createdAt: NOW, ...overrides });

const mine = said(3, "Abro a prota.");
const other = said(4, "Espero.", { seatId: "bia" });

/** Ana's screen, connected, with the session on it. */
function setup(events: TableEvent[] = [mine, other]) {
	const store = makeStore();
	store.dispatch(connectionChanged("open"));
	store.dispatch(
		snapshotLoaded(makeSnapshot({ mySeatId: "ana", seats: makeSeatList(seats), events })),
	);
	const tableId = store.getState().table.tableId!;
	render(
		<Provider store={store}>
			<TooltipProvider>
				<FeedList onOpenChapter={() => {}} />
			</TooltipProvider>
		</Provider>,
	);
	const receive = (...received: TableEvent[]) =>
		act(() => {
			store.dispatch(eventsReceived({ tableId, events: received }));
		});
	return { store, tableId, receive, user: userEvent.setup() };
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
		expect(article.querySelector("p")).toBeNull();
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
			text: "Abro a porta.",
			clientCmdId: expect.any(String) as string,
		});

		await act(async () => saves[0]!.resolve({ event: makeEdit(5, mine, "Abro a porta.") }));
		noBox();
		expect(screen.getByText("Abro a porta.")).toBeInTheDocument();
		expect(screen.queryByText("Abro a prota.")).toBeNull();
		expect(button("Mensagem editada. Ver versões")).toBeInTheDocument();
	});

	it("a failure keeps the text and 'Tentar de novo' sends the same id", async () => {
		const { user } = setup();
		await user.click(pencils()[0]!);
		await user.type(box(), "!");
		await user.click(button("Salvar edição"));
		await act(async () => saves[0]!.reject(new ApiError("network")));
		expect(screen.getByRole("alert")).toHaveTextContent(SAVE_ERROR);
		expect(box()).toHaveValue("Abro a prota.!");

		await user.click(button("Tentar de novo"));
		expect(screen.queryByRole("alert")).toBeNull();
		expect(sentIds()).toHaveLength(2);
		expect(new Set(sentIds()).size).toBe(1);
		await act(async () => saves[1]!.resolve({ event: makeEdit(5, mine, "Abro a prota.!") }));
		noBox();
	});

	it("says why when the session closed before the save arrived", async () => {
		const { user } = setup();
		await user.click(pencils()[0]!);
		await user.type(box(), "!");
		await user.click(button("Salvar edição"));
		await act(async () => saves[0]!.reject(new ApiError("chapter_closed")));
		expect(screen.getByRole("alert")).toHaveTextContent(
			"A sessão foi encerrada e a mensagem não pode mais ser editada.",
		);
		expect(box()).toHaveValue("Abro a prota.!");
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
