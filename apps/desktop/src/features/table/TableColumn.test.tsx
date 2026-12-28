import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PostedMessage } from "@rpg/core";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiError, markConversationRead, postMessage } from "@/services/api";
import { tabChosen } from "@/store/composerSlice";
import { connectionChanged } from "@/store/connectionSlice";
import { makeStore, type AppStore } from "@/store/store";
import { eventsReceived, presenceChanged, snapshotLoaded, syncAdvanced } from "@/store/tableSlice";
import { makeEvent, makeSnapshot } from "@/test/fixtures";
import { fakeListLayout, ROW } from "@/test/listLayout";
import { stubWindowFocus } from "@/test/window";
import { TableColumn } from "./TableColumn";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, postMessage: vi.fn(), markConversationRead: vi.fn() };
});

const postMessageMock = vi.mocked(postMessage);
const markReadMock = vi.mocked(markConversationRead);
const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";

function openStore(): AppStore {
	const store = makeStore();
	store.dispatch(
		snapshotLoaded(makeSnapshot({ table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 } })),
	);
	store.dispatch(presenceChanged({ tableId: TABLE_ID, online: ["gm"] }));
	store.dispatch(connectionChanged("open"));
	return store;
}

const renderColumn = (store: AppStore) =>
	render(
		<Provider store={store}>
			<TooltipProvider>
				<TableColumn tableId={TABLE_ID} shown />
			</TooltipProvider>
		</Provider>,
	);

const tab = (name: string) => screen.getByRole("tab", { name });
const box = () => screen.getByRole("textbox", { name: "Mensagem na Conversa" });

beforeEach(() => {
	postMessageMock.mockReset();
	markReadMock.mockReset();
	markReadMock.mockImplementation(async (_, seq) => ({ seq }));
	stubWindowFocus(true);
});
afterEach(() => vi.restoreAllMocks());

describe("TableColumn (Phase 2 D-06)", () => {
	it("opens on 'Conversa (OOC)', with who is online in the other tab's label", () => {
		renderColumn(openStore());
		expect(screen.getAllByRole("tab").map((item) => item.textContent)).toEqual([
			"Conversa (OOC)",
			"Participantes · 1",
		]);
		expect(tab("Conversa (OOC)")).toHaveAttribute("aria-selected", "true");
		// Over the pill of the active tab the secondary color would have 3.67:1.
		expect(screen.getByText("(OOC)")).toHaveClass(
			"font-normal",
			"text-muted-foreground",
			"in-data-[state=active]:text-foreground",
		);
		expect(screen.getByRole("log", { name: "Conversa da mesa" })).toBeInTheDocument();
	});

	it("draws the active tab as a pill, with nothing left of the underline", () => {
		renderColumn(openStore());
		for (const item of screen.getAllByRole("tab")) {
			expect(item).toHaveClass("isolate", "after:-z-10", "after:bg-frame");
			expect(item).not.toHaveClass(
				"after:bg-foreground",
				"group-data-[orientation=horizontal]/tabs:after:h-0.5",
				"group-data-[orientation=horizontal]/tabs:after:bottom-[-5px]",
			);
		}
	});

	it("shows the participants in the second tab and remembers the tab per table", async () => {
		const store = openStore();
		const { unmount } = renderColumn(store);
		await userEvent.click(tab("Participantes · 1"));
		expect(screen.getByRole("heading", { name: "Participantes" })).toBeInTheDocument();
		expect(screen.queryByRole("log")).toBeNull();

		unmount();
		renderColumn(store);
		expect(tab("Participantes · 1")).toHaveAttribute("aria-selected", "true");
	});

	it("keeps the Conversa draft through 'Participantes' and back", async () => {
		renderColumn(openStore());
		await userEvent.type(box(), "ainda escrevendo");
		await userEvent.click(tab("Participantes · 1"));
		await userEvent.click(tab("Conversa (OOC)"));
		expect(box()).toHaveValue("ainda escrevendo");
	});

	it("a send that fails while the other tab is open shows its error on the way back", async () => {
		renderColumn(openStore());
		let reject: (error: ApiError) => void = () => {};
		postMessageMock.mockReturnValueOnce(new Promise<PostedMessage>((_, r) => (reject = r)));
		await userEvent.type(box(), "oi{Enter}");
		await userEvent.click(tab("Participantes · 1"));
		await act(async () => reject(new ApiError("network")));
		await userEvent.click(tab("Conversa (OOC)"));
		expect(box()).toHaveValue("oi");
		expect(screen.getByRole("alert")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Tentar novamente" })).toBeEnabled();
	});

	it("leaves room for the Sheet's close button only when asked", () => {
		const store = openStore();
		const { unmount } = renderColumn(store);
		expect(screen.getByRole("tablist")).not.toHaveClass("pr-12");
		unmount();
		render(
			<Provider store={store}>
				<TooltipProvider>
					<TableColumn tableId={TABLE_ID} shown inSheet />
				</TooltipProvider>
			</Provider>,
		);
		expect(screen.getByRole("tablist")).toHaveClass("pr-12");
	});

	it("shows each tab's skeletons while the table opens", async () => {
		renderColumn(makeStore());
		expect(screen.getByTestId("conversation-skeleton")).toBeInTheDocument();
		expect(box()).toBeDisabled();
		await userEvent.click(tab("Participantes · 0"));
		expect(screen.getByTestId("participants-skeleton").children).toHaveLength(3);
	});
});

describe("the unread pill of the Conversa (FEED-03, UI-SPEC Não lidas)", () => {
	/** A message of the Conversa by somebody else, arriving live. */
	const arrive = (store: AppStore, ...seqs: number[]) =>
		act(() => {
			const events = seqs.map((seq) =>
				makeEvent({ seq, type: "ooc", seatId: "p1", body: `msg ${seq}`, chapterNumber: null }),
			);
			store.dispatch(eventsReceived({ tableId: TABLE_ID, events }));
			store.dispatch(syncAdvanced({ tableId: TABLE_ID, through: seqs.at(-1)! }));
		});
	const conversationTab = () => screen.getAllByRole("tab")[0]!;

	it("shows what is new to whoever is in 'Participantes': none, 1, 9, then 9+", async () => {
		const store = openStore();
		renderColumn(store);
		await userEvent.click(tab("Participantes · 1"));
		expect(conversationTab()).toHaveAccessibleName("Conversa (OOC)");
		expect(conversationTab()).toHaveTextContent(/^Conversa \(OOC\)$/);

		arrive(store, 1);
		expect(conversationTab()).toHaveAccessibleName("Conversa (OOC), 1 mensagem nova");
		const pill = screen.getByText("1");
		expect(conversationTab()).toContainElement(pill);
		expect(pill).toHaveClass("h-5", "min-w-5", "bg-primary", "text-primary-foreground");
		expect(pill).toHaveClass("text-sm", "font-semibold");

		arrive(store, 2, 3, 4, 5, 6, 7, 8, 9);
		expect(conversationTab()).toHaveAccessibleName("Conversa (OOC), 9 mensagens novas");
		arrive(store, 10);
		expect(conversationTab()).toHaveAccessibleName("Conversa (OOC), 9+ mensagens novas");
		expect(screen.getByText("9+")).toBeInTheDocument();
		expect(markReadMock).not.toHaveBeenCalled();
	});

	it("opening the tab takes the pill away and tells the server how far it was read", async () => {
		const store = openStore();
		renderColumn(store);
		await userEvent.click(tab("Participantes · 1"));
		arrive(store, 1, 2, 3);
		await userEvent.click(tab("Conversa (OOC), 3 mensagens novas"));
		expect(conversationTab()).toHaveAccessibleName("Conversa (OOC)");
		// Leaving the tab sends what was waiting to be sent.
		expect(markReadMock).not.toHaveBeenCalled();
		await userEvent.click(tab("Participantes · 1"));
		expect(markReadMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 3);
	});

	it("counts what the server says was left from before, older than the messages loaded", async () => {
		const store = makeStore();
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
					headSeq: 300,
					conversationCursor: 12,
					conversationUnread: 4,
				}),
			),
		);
		store.dispatch(tabChosen({ tableId: TABLE_ID, tab: "participants" }));
		renderColumn(store);
		expect(conversationTab()).toHaveAccessibleName("Conversa (OOC), 4 mensagens novas");
		arrive(store, 301);
		expect(conversationTab()).toHaveAccessibleName("Conversa (OOC), 5 mensagens novas");
	});

	it("at the end of the Conversa it never shows, even without the focus; elsewhere it does", async () => {
		const store = openStore();
		renderColumn(store);
		act(() => stubWindowFocus(false));
		arrive(store, 1, 2);
		expect(conversationTab()).toHaveAccessibleName("Conversa (OOC)");
		expect(screen.queryByText("2")).toBeNull();
		// Not read, only not announced: from the other tab it is news.
		await userEvent.click(tab("Participantes · 1"));
		expect(conversationTab()).toHaveAccessibleName("Conversa (OOC), 2 mensagens novas");
		expect(markReadMock).not.toHaveBeenCalled();
	});

	it("shows to a reader 200px above the end, with 'Novas mensagens', until they get there", () => {
		const layout = fakeListLayout();
		try {
			const store = openStore();
			renderColumn(store);
			arrive(store, 1, 2, 3, 4, 5, 6, 7, 8);
			const list = screen.getByRole("log");
			list.scrollTop = 200;
			fireEvent.scroll(list);
			expect(conversationTab()).toHaveAccessibleName("Conversa (OOC)");
			arrive(store, 9);
			expect(conversationTab()).toHaveAccessibleName("Conversa (OOC), 1 mensagem nova");
			expect(screen.getByRole("button", { name: "Novas mensagens" })).toBeInTheDocument();
			list.scrollTop = 20 * ROW;
			fireEvent.scroll(list);
			expect(conversationTab()).toHaveAccessibleName("Conversa (OOC)");
			expect(screen.queryByRole("button", { name: "Novas mensagens" })).toBeNull();
		} finally {
			layout.restore();
		}
	});
});
