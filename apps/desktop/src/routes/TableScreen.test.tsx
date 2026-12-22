import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Chapter, Snapshot } from "@rpg/core";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tokenKey } from "@/platform/browser";
import { getLastTableId, setLastTableId } from "@/services/prefs";
import { makeStore } from "@/store/store";
import { connectionChanged, connectionLost, connectionOpened } from "@/store/connectionSlice";
import {
	chaptersUpdated,
	feedReloadStarted,
	snapshotLoaded,
	tableRefused,
} from "@/store/tableSlice";
import { strings } from "@/strings";
import { TableScreen } from "./TableScreen";
import {
	makeChapter,
	makeChapterList,
	makeEvent,
	makeSeatList,
	makeSnapshot,
} from "@/test/fixtures";
import { stubNarrowWindow } from "@/test/window";

// The live connection is plan 01-06's; these cases exercise the HTTP open path only.
vi.mock("@/services/socket", () => ({ connectTable: () => () => {}, reconnectNow: () => {} }));

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const SNAPSHOT_PATH = `/api/tables/${TABLE_ID}/snapshot`;
const NARRATION = "A porta range e uma luz fraca aparece no corredor.";

const snapshot: Snapshot = makeSnapshot({
	table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
	mySeatId: "gm",
	seats: makeSeatList(),
	events: [
		makeEvent({ seq: 1, type: "table.created", createdAt: 1, chapterNumber: null }),
		makeEvent({ seq: 2, type: "chapter.opened", createdAt: 2 }),
		makeEvent({ seq: 3, type: "narration", body: NARRATION, createdAt: 2 }),
	],
	chapters: makeChapterList([makeChapter({ openedAt: 2 })]),
});

/** The story composer's box (the Conversa has its own box beside it). */
const storyBox = () =>
	screen.queryByRole("textbox", {
		name: new RegExp(`${strings.composer.gmPlaceholder}|${strings.composer.connecting}`),
	});

type Answer = { status: number; body: unknown } | "offline";

/** Mocks the global fetch (not the api module): apiFetch → ApiError → openTable → screen. */
function answerSnapshot(...answers: Answer[]) {
	const queue = [...answers];
	return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
		const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
		if (!url.endsWith(SNAPSHOT_PATH)) throw new Error(`unexpected request ${url}`);
		const answer = queue.length > 1 ? queue.shift()! : queue[0]!;
		if (answer === "offline") throw new TypeError("Failed to fetch");
		return new Response(JSON.stringify(answer.body), {
			status: answer.status,
			headers: { "Content-Type": "application/json" },
		});
	});
}

function renderTable(state?: unknown, store = makeStore()) {
	const router = createMemoryRouter(
		[
			{ path: "/mesa/:tableId", element: <TableScreen /> },
			{ path: "/mesas", element: <p data-testid="tables-screen" /> },
		],
		{ initialEntries: [{ pathname: `/mesa/${TABLE_ID}`, state }] },
	);
	render(
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>,
	);
	return router;
}

async function expectOffline() {
	expect(
		await screen.findByRole("heading", { name: strings.table.openErrorTitle }),
	).toBeInTheDocument();
	expect(screen.getByText(strings.table.openErrorBody)).toBeInTheDocument();
	expect(screen.getByRole("button", { name: strings.table.retry })).toBeInTheDocument();
	expect(screen.getByRole("link", { name: strings.table.backToTablesLong })).toHaveAttribute(
		"href",
		"/mesas",
	);
}

async function expectNotFound() {
	expect(
		await screen.findByRole("heading", { name: strings.table.notFoundTitle }),
	).toBeInTheDocument();
	expect(screen.getByText(strings.table.notFoundBody)).toBeInTheDocument();
	expect(screen.queryByRole("button", { name: strings.table.retry })).not.toBeInTheDocument();
	expect(screen.getByRole("link", { name: strings.table.backToTablesLong })).toHaveAttribute(
		"href",
		"/mesas",
	);
}

beforeEach(() => {
	localStorage.setItem(tokenKey(location.host), "stored-token");
});

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe("TableScreen open errors (UI-SPEC Estados de conexão)", () => {
	it("explains a table that cannot open because there is no connection", async () => {
		answerSnapshot("offline");
		renderTable();
		await expectOffline();
	});

	it("reads a server failure (internal) as the same connection problem", async () => {
		answerSnapshot({ status: 500, body: { error: "internal" } });
		renderTable();
		await expectOffline();
	});

	it.each(["not_member", "table_not_found"])(
		"shows 'Mesa não encontrada' for %s, with the way back to the list",
		async (code) => {
			answerSnapshot({ status: 404, body: { error: code } });
			const router = renderTable();
			await expectNotFound();

			await userEvent.click(screen.getByRole("link", { name: strings.table.backToTablesLong }));
			expect(await screen.findByTestId("tables-screen")).toBeInTheDocument();
			expect(router.state.location.pathname).toBe("/mesas");
		},
	);

	it("leaves for S4 with the notice when the last table is gone while reopening it (D-13)", async () => {
		setLastTableId(TABLE_ID);
		answerSnapshot({ status: 404, body: { error: "not_member" } });
		const router = renderTable({ fromStart: true });

		expect(await screen.findByTestId("tables-screen")).toBeInTheDocument();
		expect(router.state.location.pathname).toBe("/mesas");
		expect(router.state.location.state).toEqual({ notice: "lastTableGone" });
		expect(getLastTableId()).toBeNull();
	});

	it("keeps the last table when reopening it only failed for lack of connection", async () => {
		setLastTableId(TABLE_ID);
		answerSnapshot("offline");
		const router = renderTable({ fromStart: true });

		await expectOffline();
		expect(router.state.location.pathname).toBe(`/mesa/${TABLE_ID}`);
		expect(getLastTableId()).toBe(TABLE_ID);
	});

	it("'Tentar de novo' opens the table again and shows the feed when it works", async () => {
		const fetchMock = answerSnapshot("offline", { status: 200, body: snapshot });
		renderTable();
		await expectOffline();

		await userEvent.click(screen.getByRole("button", { name: strings.table.retry }));

		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "A Sala Escura" })).toBeInTheDocument();
		expect(
			screen.queryByRole("heading", { name: strings.table.openErrorTitle }),
		).not.toBeInTheDocument();
		await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
	});
});

describe("TableScreen layout (UI-SPEC S5, Estados de conexão)", () => {
	it("while the table opens shows the feed and Conversa skeletons and disabled composers", async () => {
		let release: (response: Response) => void = () => {};
		vi.spyOn(globalThis, "fetch").mockImplementation(
			() => new Promise<Response>((resolve) => (release = resolve)),
		);
		renderTable();

		expect(await screen.findByTestId("feed-skeleton")).toBeInTheDocument();
		expect(screen.getByTestId("conversation-skeleton")).toBeInTheDocument();
		for (const box of screen.getAllByRole("textbox")) {
			expect(box).toBeDisabled();
			expect(box).toHaveAttribute("placeholder", strings.composer.connecting);
		}

		release(
			new Response(JSON.stringify(snapshot), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			}),
		);
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		expect(screen.queryByTestId("feed-skeleton")).not.toBeInTheDocument();
	});

	it("wide window: the column sits beside the story and the header has no buttons for it", async () => {
		answerSnapshot({ status: 200, body: snapshot });
		renderTable();
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		expect(screen.getByRole("complementary")).toContainElement(
			screen.getByRole("log", { name: "Conversa da mesa" }),
		);
		expect(screen.queryByRole("button", { name: "Conversa (OOC)" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Participantes, 0 online" })).toBeNull();
	});

	it("narrow window: 'Conversa (OOC)' opens the Sheet on its tab and the draft survives", async () => {
		stubNarrowWindow();
		const store = makeStore();
		store.dispatch(connectionChanged("open"));
		answerSnapshot({ status: 200, body: snapshot });
		renderTable(undefined, store);
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		expect(screen.queryByRole("complementary")).toBeNull();
		expect(screen.queryByRole("log", { name: "Conversa da mesa" })).toBeNull();

		const button = screen.getByRole("button", { name: "Conversa (OOC)" });
		expect(within(button).getByText("(OOC)")).toHaveClass("font-normal", "text-muted-foreground");
		await userEvent.click(button);
		let sheet = await screen.findByRole("dialog", { name: "Conversa (OOC)" });
		await userEvent.type(
			within(sheet).getByRole("textbox", { name: "Mensagem na Conversa" }),
			"já volto",
		);
		await userEvent.click(within(sheet).getByRole("button", { name: strings.common.close }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

		await userEvent.click(screen.getByRole("button", { name: "Conversa (OOC)" }));
		sheet = await screen.findByRole("dialog", { name: "Conversa (OOC)" });
		expect(within(sheet).getByRole("textbox", { name: "Mensagem na Conversa" })).toHaveValue(
			"já volto",
		);
	});

	it("narrow window: 'Participantes' opens the same Sheet on its tab", async () => {
		stubNarrowWindow();
		answerSnapshot({ status: 200, body: snapshot });
		renderTable();
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();

		const button = screen.getByRole("button", { name: "Participantes, 0 online" });
		expect(button).toHaveTextContent("0 online");
		await userEvent.click(button);

		const sheet = await screen.findByRole("dialog", { name: strings.participants.title });
		expect(within(sheet).getByRole("tab", { name: "Participantes · 0" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		expect(within(sheet).getByText("Mestre")).toBeInTheDocument();
		expect(within(sheet).getByText("Nenhum jogador ainda.")).toBeInTheDocument();
		expect(within(sheet).getByRole("button", { name: strings.common.close })).toBeInTheDocument();
	});

	it("gives icon-only header buttons their names (below 640px)", async () => {
		answerSnapshot({ status: 200, body: snapshot });
		renderTable();
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();

		expect(screen.getByRole("link", { name: strings.table.backToTables })).toHaveAttribute(
			"href",
			"/mesas",
		);
		expect(screen.getByRole("button", { name: "Mais opções da mesa" })).toBeInTheDocument();
	});

	it("'Convidar' moved to the '⋯' menu, the last control of the header, and opens D1", async () => {
		const invite = `/api/tables/${TABLE_ID}/invite`;
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = input instanceof Request ? input.url : String(input);
			return url.endsWith(invite)
				? new Promise<Response>(() => {})
				: new Response(JSON.stringify(snapshot), { status: 200 });
		});
		renderTable();
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		const header = screen.getByRole("heading", { name: "A Sala Escura" }).parentElement!;
		expect(within(header).getAllByRole("button").at(-1)).toHaveAccessibleName(
			"Mais opções da mesa",
		);
		expect(screen.queryByRole("button", { name: "Convidar" })).toBeNull();

		await userEvent.click(within(header).getByRole("button", { name: "Mais opções da mesa" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "Convidar" }));
		expect(await screen.findByRole("dialog", { name: "Convidar para a mesa" })).toBeInTheDocument();
	});
});

describe("TableScreen story footer (Phase 2 D-15)", () => {
	const noSession = makeSnapshot({
		table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
		mySeatId: "gm",
		seats: makeSeatList(),
		events: [makeEvent({ seq: 1, type: "table.created", chapterNumber: null })],
		chapters: makeChapterList([], 0),
	});

	it("shows the notice instead of the composer while no session is open", async () => {
		answerSnapshot({ status: 200, body: noSession });
		renderTable();
		expect(
			await screen.findByText("A história começa quando você abrir a Sessão 1."),
		).toBeInTheDocument();
		expect(storyBox()).not.toBeInTheDocument();
		// D-08: the Conversa does not depend on a session.
		expect(screen.getByRole("textbox", { name: "Mensagem na Conversa" })).toBeInTheDocument();
		expect(screen.getByRole("log", { name: "Conversa da mesa" })).toHaveTextContent(
			"Bea criou a mesa.",
		);
	});

	it("shows the composer when a session is open", async () => {
		answerSnapshot({ status: 200, body: snapshot });
		renderTable();
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		expect(storyBox()).toBeInTheDocument();
		expect(
			screen.queryByText("A história começa quando você abrir a Sessão 1."),
		).not.toBeInTheDocument();
	});

	it("GM, last session closed: 'Abrir Sessão 2' in the footer opens D4", async () => {
		const closedTable = makeSnapshot({
			...snapshot,
			chapters: makeChapterList([makeChapter({ openedAt: 2, closedAt: 3 })], 2),
		});
		answerSnapshot({ status: 200, body: closedTable });
		renderTable();
		await userEvent.click(await screen.findByRole("button", { name: "Abrir Sessão 2" }));
		expect(await screen.findByRole("dialog", { name: "Abrir a Sessão 2" })).toBeInTheDocument();
	});

	it("GM, empty table: 'Abrir Sessão 1' in the feed opens D4", async () => {
		answerSnapshot({ status: 200, body: noSession });
		renderTable();
		await userEvent.click(await screen.findByRole("button", { name: "Abrir Sessão 1" }));
		expect(await screen.findByRole("dialog", { name: "Abrir a Sessão 1" })).toBeInTheDocument();
	});
});

describe("TableScreen keeps the draft when the session closes (Phase 2 D-15)", () => {
	const open = makeChapter({ openedAt: 2 });
	const closed = { ...open, closedAt: 9 };
	const second = makeChapter({ number: 2, openedAt: 10 });
	const push = (store: ReturnType<typeof makeStore>, items: Chapter[], revision: number) =>
		act(() => {
			store.dispatch(
				chaptersUpdated({ tableId: TABLE_ID, chapters: makeChapterList(items, revision) }),
			);
		});

	it.each([
		["reopens it", [open]],
		["opens the next one", [closed, second]],
	])("the text and the pending clientCmdId are back when the GM %s", async (_, after) => {
		const posted: unknown[] = [];
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			const url = input instanceof Request ? input.url : String(input);
			if (url.endsWith("/messages")) {
				posted.push(JSON.parse(String(init?.body)));
				throw new TypeError("Failed to fetch");
			}
			return new Response(JSON.stringify(snapshot), { status: 200 });
		});
		const store = makeStore();
		store.dispatch(connectionChanged("open"));
		renderTable(undefined, store);
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		await userEvent.type(storyBox()!, "A luz apaga.{Enter}");
		expect(await screen.findByText(strings.composer.sendError)).toBeInTheDocument();

		push(store, [closed], 2);
		expect(storyBox()).not.toBeInTheDocument();
		expect(screen.getByText(/^A Sessão 1 foi encerrada\./)).toBeInTheDocument();
		expect(screen.getByRole("textbox", { name: "Mensagem na Conversa" })).toBeEnabled();

		push(store, after, 3);
		expect(storyBox()).toHaveValue("A luz apaga.");
		await userEvent.click(screen.getByRole("button", { name: strings.composer.retry }));
		await waitFor(() => expect(posted).toHaveLength(2));
		expect(posted[1]).toEqual(posted[0]);
	});

	it("a text typed and never sent comes back too", async () => {
		const store = makeStore();
		store.dispatch(connectionChanged("open"));
		answerSnapshot({ status: 200, body: snapshot });
		renderTable(undefined, store);
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		await userEvent.type(storyBox()!, "Ainda pens");
		push(store, [closed], 2);
		expect(storyBox()).not.toBeInTheDocument();
		push(store, [closed, second], 3);
		expect(storyBox()).toHaveValue("Ainda pens");
	});
});

describe("TableScreen when the GM opens the next session (Phase 2 D-13)", () => {
	const next = makeChapterList(
		[makeChapter({ openedAt: 2, closedAt: 9 }), makeChapter({ number: 2, openedAt: 9 })],
		2,
	);

	it("takes the person to Sessão 2 with a clean feed", async () => {
		const store = makeStore();
		answerSnapshot({ status: 200, body: snapshot });
		renderTable(undefined, store);
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();

		act(() => {
			store.dispatch(chaptersUpdated({ tableId: TABLE_ID, chapters: next }));
		});
		expect(screen.queryByText(NARRATION)).not.toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "A Sessão 2 começou" })).toBeInTheDocument();
		expect(screen.queryByTestId("feed-skeleton")).not.toBeInTheDocument();
	});

	it("shows the feed skeleton while the session on screen still has to load", async () => {
		const store = makeStore();
		answerSnapshot({
			status: 200,
			body: makeSnapshot({ table: snapshot.table, chapters: next }),
		});
		renderTable(undefined, store);
		expect(await screen.findByRole("heading", { name: "A Sessão 2 começou" })).toBeInTheDocument();

		// Sessão 1 is current again and was already known: its messages have to be read first.
		act(() => {
			store.dispatch(
				chaptersUpdated({
					tableId: TABLE_ID,
					chapters: makeChapterList(
						[makeChapter({ openedAt: 2 }), makeChapter({ number: 2, openedAt: 9, closedAt: 10 })],
						3,
					),
				}),
			);
		});
		expect(screen.getByTestId("feed-skeleton")).toBeInTheDocument();
	});
});

describe("TableScreen after a drop (FEED-08, Phase 2 D-33)", () => {
	it("a refused device sees 'Mesa não encontrada' and no connection band", async () => {
		const store = makeStore();
		answerSnapshot({ status: 200, body: snapshot });
		renderTable(undefined, store);
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		act(() => {
			store.dispatch(connectionOpened(Date.now() - 60_000));
			store.dispatch(connectionLost(Date.now() - 50_000));
		});
		expect(screen.getByTestId("connection-banner")).toBeInTheDocument();

		act(() => {
			store.dispatch(tableRefused({ tableId: TABLE_ID, code: "not_member" }));
		});
		await expectNotFound();
		expect(screen.queryByTestId("connection-banner")).not.toBeInTheDocument();
		expect(screen.queryByText(NARRATION)).not.toBeInTheDocument();
	});

	it("keeps the feed and the footer on screen while a reload waits for its snapshot", async () => {
		const store = makeStore();
		const closed = { ...snapshot, chapters: makeChapterList([makeChapter({ closedAt: 9 })]) };
		answerSnapshot({ status: 200, body: closed });
		renderTable(undefined, store);
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		expect(storyBox()).not.toBeInTheDocument();

		act(() => {
			store.dispatch(feedReloadStarted({ tableId: TABLE_ID }));
		});
		expect(screen.getByText(NARRATION)).toBeInTheDocument();
		expect(screen.queryByTestId("feed-skeleton")).not.toBeInTheDocument();
		expect(storyBox()).not.toBeInTheDocument();

		act(() => {
			store.dispatch(snapshotLoaded(makeSnapshot({ table: snapshot.table })));
		});
		expect(screen.queryByText(NARRATION)).not.toBeInTheDocument();
		expect(storyBox()).toBeInTheDocument();
	});
});
