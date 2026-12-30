import { act, fireEvent, render, screen } from "@testing-library/react";
import type { CurrentEvent, Seat, TableEvent } from "@rpg/core";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Composer } from "@/features/composer/Composer";
import { copyText } from "@/lib/clipboard";
import { sendStarted } from "@/store/composerSlice";
import { connectionChanged } from "@/store/connectionSlice";
import { makeStore } from "@/store/store";
import { chaptersUpdated, snapshotLoaded } from "@/store/tableSlice";
import {
	makeChapter,
	makeChapterList,
	makeCurrentEvent,
	makeSeat,
	makeSeatList,
	makeSnapshot,
} from "@/test/fixtures";
import { menuLines } from "@/test/menu";
import { HOLD_MS } from "./messageAction";
import { MENU_COPIED_MS } from "./MessageMenu";
import { MessageItem } from "./MessageItem";

vi.mock("@/lib/clipboard", () => ({ copyText: vi.fn() }));
const copyTextMock = vi.mocked(copyText);

const seats: Seat[] = [
	makeSeat(),
	makeSeat({ id: "ana", role: "player", displayName: "Ana", joinedAt: 2 }),
	makeSeat({ id: "bia", role: "player", displayName: "Bia", joinedAt: 3 }),
];
const mine = makeCurrentEvent({ seq: 3, type: "action", seatId: "ana", body: "Abro a porta." });
const theirs = makeCurrentEvent({ seq: 4, type: "speech", seatId: "bia", body: "Espera." });
const several = makeCurrentEvent({
	seq: 5,
	seatId: "ana",
	blocks: [
		{ type: "action", text: "Encosto a mão." },
		{ type: "speech", text: "Tem alguém?" },
	],
});

const touch = { pointerType: "touch", clientX: 50, clientY: 50 };
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
/** The menu goes away, and only then does what was chosen happen. */
const settle = () => wait(1);

/** Ana's screen, connected, with her composer and the message. */
function setup(event: CurrentEvent = mine) {
	const store = makeStore();
	const events: TableEvent[] = [event];
	store.dispatch(connectionChanged("open"));
	store.dispatch(
		snapshotLoaded(makeSnapshot({ mySeatId: "ana", seats: makeSeatList(seats), events })),
	);
	const tableId = store.getState().table.tableId!;
	render(
		<Provider store={store}>
			<TooltipProvider>
				<MessageItem event={event} authorName="Ana" />
				<Composer tableId={tableId} />
			</TooltipProvider>
		</Provider>,
	);
	const closeSession = () =>
		act(() => {
			const chapters = makeChapterList([makeChapter({ closedAt: 5 })], 2);
			store.dispatch(chaptersUpdated({ tableId, chapters }));
		});
	return { store, tableId, closeSession };
}

const article = () => document.querySelector("article")!;
const menu = () => screen.queryByRole("menu", { name: "Opções da mensagem" });
const item = (name: string) => screen.getByRole("menuitem", { name });
function hold() {
	fireEvent.pointerDown(article(), touch);
	wait(HOLD_MS);
	fireEvent.pointerUp(article(), touch);
}
/** A new press on an item: down, up and the click they make. */
async function choose(name: string) {
	const target = item(name);
	await act(async () => {
		fireEvent.pointerDown(target, touch);
		fireEvent.pointerUp(target, touch);
		fireEvent.click(target, { detail: 1 });
	});
	settle();
}

beforeEach(() => {
	vi.useFakeTimers();
	copyTextMock.mockReset();
});
afterEach(() => void vi.useRealTimers());

describe("MessageMenu: the options of a held message", () => {
	it("on my message, the three in order", () => {
		setup();
		hold();
		expect(menuLines(menu()!)).toEqual(["Responder", "Copiar texto", "Editar mensagem"]);
	});

	it("on somebody else's, answer and copy", () => {
		setup(theirs);
		hold();
		expect(menuLines(menu()!)).toEqual(["Responder", "Copiar texto"]);
	});

	it("there is none in a closed session", () => {
		const { closeSession } = setup();
		closeSession();
		hold();
		expect(menu()).toBeNull();
	});

	it("closes when the session closes under it, and the focus goes to the message", () => {
		const { closeSession } = setup();
		hold();
		closeSession();
		settle();
		expect(menu()).toBeNull();
		expect(article()).toHaveFocus();
	});

	it("releasing over an item without a press on it chooses nothing", () => {
		setup();
		hold();
		fireEvent.pointerUp(item("Responder"), touch);
		settle();
		expect(menu()).not.toBeNull();
		expect(screen.queryByRole("button", { name: "Cancelar resposta" })).toBeNull();
	});

	it("'Responder' closes, shows the answer and puts the focus in the box", async () => {
		setup();
		hold();
		await choose("Responder");
		expect(menu()).toBeNull();
		expect(screen.getByRole("button", { name: "Cancelar resposta" })).toBeInTheDocument();
		expect(screen.getByRole("textbox")).toHaveFocus();
	});

	it("'Responder' is off while sending, a press on it changes nothing, and it comes back", async () => {
		const { store, tableId } = setup();
		act(() => {
			store.dispatch(sendStarted({ tableId, channel: "story", cmdId: "c1", signature: "s" }));
		});
		hold();
		expect(item("Responder")).toHaveAttribute("aria-disabled", "true");
		await choose("Responder");
		expect(menu()).not.toBeNull();
		expect(store.getState().composer.drafts[tableId]?.story?.reply ?? null).toBeNull();
	});

	it("'Editar mensagem' closes and opens the edit with the focus in its box", async () => {
		setup();
		hold();
		await choose("Editar mensagem");
		settle();
		expect(menu()).toBeNull();
		expect(screen.getByRole("textbox", { name: "Texto da mensagem" })).toHaveFocus();
	});

	it("Esc closes it and the focus goes back to the message", () => {
		setup();
		hold();
		fireEvent.keyDown(menu()!, { key: "Escape" });
		settle();
		expect(menu()).toBeNull();
		expect(article()).toHaveFocus();
	});
});

describe("MessageMenu: 'Copiar texto'", () => {
	it("copies one block as it is, says so for 1 s and closes", async () => {
		copyTextMock.mockResolvedValue(true);
		setup();
		hold();
		await choose("Copiar texto");
		expect(copyTextMock).toHaveBeenCalledExactlyOnceWith("Abro a porta.");
		expect(item("Copiado!")).toBeInTheDocument();
		wait(MENU_COPIED_MS - 2);
		expect(menu()).not.toBeNull();
		wait(1);
		settle();
		expect(menu()).toBeNull();
		expect(article()).toHaveFocus();
	});

	it("copies several blocks one per paragraph, the speeches between quotes", async () => {
		copyTextMock.mockResolvedValue(true);
		setup(several);
		hold();
		await choose("Copiar texto");
		expect(copyTextMock).toHaveBeenCalledExactlyOnceWith("Encosto a mão.\n\n“Tem alguém?”");
	});

	it("a failure is said in the item, the menu stays, and the next press copies", async () => {
		copyTextMock.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
		setup();
		hold();
		await choose("Copiar texto");
		wait(5000);
		expect(item("Erro. Tente novamente.")).toHaveAttribute("data-variant", "destructive");
		expect(screen.getByRole("alert")).toHaveTextContent("Erro ao copiar. Tente novamente.");
		await choose("Erro. Tente novamente.");
		expect(copyTextMock).toHaveBeenCalledTimes(2);
		expect(item("Copiado!")).toBeInTheDocument();
	});
});
