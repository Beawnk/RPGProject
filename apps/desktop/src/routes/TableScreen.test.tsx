import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Chapter, MyTable, Snapshot } from "@rpg/core";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tokenKey } from "@/platform/browser";
import { getLastTableId, setLastTableId } from "@/services/prefs";
import { startSync } from "@/services/sync";
import { makeStore } from "@/store/store";
import { connectionChanged, connectionLost, connectionOpened } from "@/store/connectionSlice";
import {
	chaptersUpdated,
	eventsReceived,
	feedReloadStarted,
	openTable,
	snapshotLoaded,
	syncAdvanced,
	tableRefused,
} from "@/store/tableSlice";
import { strings } from "@/strings";
import { StartGate } from "./StartGate";
import { TableScreen } from "./TableScreen";
import { TablesScreen } from "./TablesScreen";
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
import { fakeListLayout } from "@/test/listLayout";
import { AWAY_SEATS, fakeRoom, playBefore, playWhileAway, type FakeRoom } from "@/test/fakeRoom";
import { readAppMenu } from "@/test/menu";
import { stubNarrowWindow, stubWindowFocus } from "@/test/window";

// The live connection is plan 01-06's; these cases exercise the HTTP open path only.
const live = vi.hoisted(() => ({ open: 0 }));
vi.mock("@/services/socket", () => ({
	connectTable: () => {
		live.open += 1;
		return () => {
			live.open -= 1;
		};
	},
	reconnectNow: () => {},
}));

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

/** Phase 2.2 D-04: one ⋯ on the screen, and nothing of the table in it. */
async function expectOnlyOrnamentsInMenu() {
	expect(await readAppMenu(userEvent.setup())).toEqual(["Enfeites"]);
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

/** Phase 2 D-22: the state of the old device, with the table's name when it is known. */
async function expectSeatMoved(name?: string) {
	expect(
		await screen.findByRole("heading", { name: strings.table.seatMovedTitle }),
	).toBeInTheDocument();
	expect(screen.getByRole("alert")).toHaveTextContent(
		`Alguém usou um código de recuperação para levar seu lugar na mesa${name ? ` ${name}` : ""} para outro aparelho. Se não foi você, fale com quem mestra a mesa.`,
	);
	expect(screen.getByRole("link", { name: strings.table.backToTablesLong })).toHaveAttribute(
		"href",
		"/mesas",
	);
	// Not a lost connection, not a missing table, and nothing of the table around it.
	expect(screen.queryByRole("button", { name: strings.table.retry })).not.toBeInTheDocument();
	expect(screen.queryByTestId("connection-banner")).not.toBeInTheDocument();
	expect(screen.queryByText(strings.table.notFoundTitle)).not.toBeInTheDocument();
	expect(screen.queryByRole("log")).not.toBeInTheDocument();
	expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
	expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
	// Phase 2.2 D-04: the ⋯ is on every screen, here without anything of the table.
	expect(screen.getAllByRole("button")).toHaveLength(1);
	await expectOnlyOrnamentsInMenu();
	expect(live.open).toBe(0);
	// The device is still good for its other tables.
	expect(localStorage.getItem(tokenKey(location.host))).toBe("stored-token");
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
		await expectOnlyOrnamentsInMenu();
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
			await expectOnlyOrnamentsInMenu();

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

describe("TableScreen on the old device after a recovery (ACCS-05, Phase 2 D-22)", () => {
	const WHISPER = "Só você viu a carta.";
	const asPlayer: Snapshot = makeSnapshot({
		table: snapshot.table,
		chapters: snapshot.chapters,
		mySeatId: "ana",
		seats: makeSeatList([
			makeSeat({ id: "gm" }),
			makeSeat({ id: "ana", displayName: "Ana", role: "player" }),
		]),
		events: [
			makeEvent({ seq: 2, type: "chapter.opened", createdAt: 2 }),
			makeEvent({ seq: 3, type: "action", seatId: "ana", body: "Abro a porta.", createdAt: 2 }),
			makeEvent({
				seq: 4,
				type: "narration",
				body: WHISPER,
				createdAt: 3,
				audience: { kind: "whisper", to: ["ana"] },
			}),
		],
	});

	/** GET /snapshot answers; every command answers 410 seat_moved. */
	function answerCommandsWithMoved() {
		return vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			const moved = init?.method !== "GET" || !String(input).endsWith(SNAPSHOT_PATH);
			return new Response(JSON.stringify(moved ? { error: "seat_moved" } : asPlayer), {
				status: moved ? 410 : 200,
				headers: { "Content-Type": "application/json" },
			});
		});
	}

	async function openAsPlayer(state?: unknown) {
		const store = makeStore();
		answerCommandsWithMoved();
		renderTable(state, store);
		expect(await screen.findByText(WHISPER)).toBeInTheDocument();
		act(() => {
			store.dispatch(connectionOpened(Date.now()));
		});
		expect(live.open).toBe(1);
		return store;
	}

	it("with the table open, the state takes the place of the feed and of all around it", async () => {
		const store = await openAsPlayer();
		const box = screen.getByRole("textbox", { name: strings.composer.actionPlaceholder });
		await userEvent.type(box, "sussurro pela metade");
		act(() => {
			store.dispatch(connectionLost(Date.now() - 50_000));
		});
		expect(screen.getByTestId("connection-banner")).toBeInTheDocument();

		act(() => {
			store.dispatch(tableRefused({ tableId: TABLE_ID, code: "seat_moved" }));
		});
		await expectSeatMoved("A Sala Escura");
		expect(screen.getByRole("alert").querySelector("bdi")).toHaveTextContent("A Sala Escura");
		const { table, composer } = store.getState();
		expect(JSON.stringify({ table, composer })).not.toMatch(/Só você viu|pela metade/);
	});

	it("opening it later shows the same state, without the name when nobody knows it", async () => {
		answerSnapshot({ status: 410, body: { error: "seat_moved" } });
		renderTable();
		await expectSeatMoved();
	});

	/** Everything the old device asks: its table answers 410, and GET /api/me/tables this list. */
	function answerAsOldDevice(tables: MyTable[]) {
		const moved = [{ tableId: TABLE_ID, tableName: "A Sala Escura", movedAt: 5 }];
		return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			const [status, body] = url.endsWith("/api/me/tables")
				? [200, { tables, moved }]
				: url.endsWith("/api/devices/me")
					? [200, { deviceId: "dev-ana", displayName: "Ana" }]
					: [410, { error: "seat_moved" }];
			return new Response(JSON.stringify(body), {
				status: status as number,
				headers: { "Content-Type": "application/json" },
			});
		});
	}

	it("opened by its link, it takes the name from the list, asked for once", async () => {
		const fetchMock = answerAsOldDevice([]);
		renderTable();
		expect(await screen.findByText("A Sala Escura")).toBeInTheDocument();
		await expectSeatMoved("A Sala Escura");
		const lists = fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/api/me/tables"));
		expect(lists).toHaveLength(1);
	});

	it("reopened at the start, it leaves for S4 with its own notice and is not tried again", async () => {
		setLastTableId(TABLE_ID);
		answerAsOldDevice([]);
		const router = renderTable({ fromStart: true });
		expect(await screen.findByTestId("tables-screen")).toBeInTheDocument();
		expect(router.state.location.state).toEqual({ notice: "seatMoved", tableId: TABLE_ID });
		expect(getLastTableId()).toBeNull();
	});

	it("reopened at the start and moved while in use, it explains itself where the person is", async () => {
		const store = await openAsPlayer({ fromStart: true });
		act(() => {
			store.dispatch(tableRefused({ tableId: TABLE_ID, code: "seat_moved" }));
		});
		await expectSeatMoved("A Sala Escura");
		expect(screen.queryByTestId("tables-screen")).not.toBeInTheDocument();
	});

	describe("the whole start of the app", () => {
		function startApp() {
			setLastTableId(TABLE_ID);
			const router = createMemoryRouter(
				[
					{ path: "/", element: <StartGate /> },
					{ path: "/mesa/:tableId", element: <TableScreen /> },
					{ path: "/mesas", element: <TablesScreen /> },
				],
				{ initialEntries: ["/"] },
			);
			render(
				<Provider store={makeStore()}>
					<RouterProvider router={router} />
				</Provider>,
			);
			return router;
		}

		it("ends in 'Minhas mesas' with the notice", async () => {
			answerAsOldDevice([
				{ tableId: "t2", tableName: "Mesa do Caio", role: "player", joinedAt: 1 },
			]);
			const router = startApp();
			expect(
				await screen.findByText(
					(_text, element) =>
						element?.textContent === "Seu lugar na mesa A Sala Escura foi para outro aparelho." &&
						element.getAttribute("role") === "status",
				),
			).toBeInTheDocument();
			expect(router.state.location.pathname).toBe("/mesas");
			expect(screen.getByRole("link", { name: /Mesa do Caio/ })).toBeInTheDocument();
			expect(getLastTableId()).toBeNull();
		});

		it("ends in the welcome screen when that was the only table", async () => {
			answerAsOldDevice([]);
			startApp();
			expect(
				await screen.findByRole("heading", { name: strings.welcome.title }),
			).toBeInTheDocument();
			expect(getLastTableId()).toBeNull();
		});
	});

	it("a message refused while the socket is down leads there too", async () => {
		await openAsPlayer();
		const box = screen.getByRole("textbox", { name: strings.composer.actionPlaceholder });
		await userEvent.type(box, "Entro no corredor.{Enter}");
		await expectSeatMoved("A Sala Escura");
	});

	it("and so does an edit", async () => {
		await openAsPlayer();
		await userEvent.click(screen.getByRole("button", { name: strings.edit.button }));
		const box = screen.getByRole("textbox", { name: strings.edit.boxLabel });
		await userEvent.type(box, " Devagar.{Enter}");
		await expectSeatMoved("A Sala Escura");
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
		await expectOnlyOrnamentsInMenu();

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

	it("narrow window: Esc discards an edit in the Sheet and leaves the Sheet open (FEED-05)", async () => {
		stubNarrowWindow();
		const events = [makeEvent({ seq: 4, type: "ooc", body: "Já vlto.", chapterNumber: null })];
		answerSnapshot({
			status: 200,
			body: { ...snapshot, conversation: makePage(events), headSeq: 4 },
		});
		renderTable();
		await userEvent.click(await screen.findByRole("button", { name: "Conversa (OOC)" }));
		const sheet = await screen.findByRole("dialog", { name: "Conversa (OOC)" });
		await userEvent.click(within(sheet).getByRole("button", { name: strings.edit.button }));
		const box = within(sheet).getByRole("textbox", { name: strings.edit.boxLabel });
		await userEvent.type(box, " Não.{Escape}");
		expect(within(sheet).queryByRole("textbox", { name: strings.edit.boxLabel })).toBeNull();
		expect(within(sheet).getByText("Já vlto.")).toBeInTheDocument();
		// Outside the box Esc is the Sheet's again (the first one closes the Tooltip of the pencil).
		await userEvent.keyboard("{Escape}{Escape}");
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	});

	it("narrow window: Esc in the second box of an edit leaves the Sheet open too (FEED-10)", async () => {
		stubNarrowWindow();
		// The server takes one block in the Conversa today. The Sheet holds no other list, so this is
		// how a second box is put inside it.
		const talk = makeEvent({
			seq: 4,
			type: "message",
			chapterNumber: null,
			blocks: [
				{ type: "ooc", text: "Já vlto." },
				{ type: "ooc", text: "Dois minutos." },
			],
		});
		answerSnapshot({
			status: 200,
			body: { ...snapshot, conversation: makePage([talk]), headSeq: 4 },
		});
		renderTable();
		await userEvent.click(await screen.findByRole("button", { name: "Conversa (OOC)" }));
		const sheet = await screen.findByRole("dialog", { name: "Conversa (OOC)" });
		await userEvent.click(within(sheet).getByRole("button", { name: strings.edit.button }));
		const boxes = () => within(sheet).queryAllByRole("textbox", { name: strings.edit.boxLabel });
		expect(boxes()).toHaveLength(2);
		await userEvent.type(boxes()[1]!, " Não.{Escape}");
		expect(boxes()).toHaveLength(0);
		expect(screen.getByRole("dialog", { name: "Conversa (OOC)" })).toBeInTheDocument();
		expect(within(sheet).getByText("Dois minutos.")).toBeInTheDocument();
		await userEvent.keyboard("{Escape}{Escape}");
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	});

	it("narrow window: the first Esc cancels an answer in the Sheet, the second closes it (FEED-11)", async () => {
		stubNarrowWindow();
		const talk = makeEvent({ seq: 4, type: "ooc", body: "Que horas?" });
		const body = { ...snapshot, conversation: makePage([talk]), headSeq: 4 };
		let answerPost: (response: Response) => void = () => {};
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = input instanceof Request ? input.url : String(input);
			if (url.endsWith("/messages")) return new Promise((resolve) => (answerPost = resolve));
			return new Response(JSON.stringify(body), { status: 200 });
		});
		const store = makeStore();
		store.dispatch(connectionChanged("open"));
		renderTable(undefined, store);
		const openSheet = async () => {
			await userEvent.click(await screen.findByRole("button", { name: "Conversa (OOC)" }));
			return screen.findByRole("dialog", { name: "Conversa (OOC)" });
		};
		let sheet = await openSheet();
		await userEvent.click(within(sheet).getByRole("button", { name: "Responder à sua mensagem" }));
		const box = () => screen.getByRole("textbox", { name: "Mensagem na Conversa" });
		const cancel = () => screen.queryByRole("button", { name: "Cancelar resposta" });
		await userEvent.type(box(), "Às oito.");

		// Closing the Sheet and opening it again brings the band back.
		await userEvent.click(within(sheet).getByRole("button", { name: strings.common.close }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		sheet = await openSheet();
		expect(cancel()).toBeInTheDocument();

		// While the message is on its way, Esc neither cancels nor closes.
		await userEvent.type(box(), "{Enter}{Escape}{Escape}");
		expect(cancel()).toBeDisabled();
		expect(sheet).toBeInTheDocument();
		await act(async () => answerPost(new Response("{}", { status: 500 })));

		await userEvent.type(box(), "{Escape}");
		expect(cancel()).toBeNull();
		expect(box()).toHaveValue("Às oito.");
		expect(sheet).toBeInTheDocument();
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	});

	it("narrow window: Esc closes the versions of a message and leaves the Sheet open (FEED-05)", async () => {
		stubNarrowWindow();
		const talk = makeEvent({ seq: 4, type: "ooc", body: "Já vlto.", chapterNumber: null });
		const events = [talk, makeEdit(5, talk, "Já volto.")];
		const versions = events.map(({ seq, blocks, createdAt }) => ({ seq, blocks, createdAt }));
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = input instanceof Request ? input.url : String(input);
			if (url.endsWith("/messages/4/versions")) return Response.json({ versions });
			return Response.json({ ...snapshot, conversation: makePage(events), headSeq: 5 });
		});
		renderTable();
		await userEvent.click(await screen.findByRole("button", { name: "Conversa (OOC)" }));
		const sheet = await screen.findByRole("dialog", { name: "Conversa (OOC)" });
		await userEvent.click(within(sheet).getByRole("button", { name: strings.edit.markLabel }));
		const dialog = await screen.findByRole("dialog", { name: strings.versions.title });
		expect(await within(dialog).findByText("Já vlto.")).toBeInTheDocument();
		await userEvent.keyboard("{Escape}");
		expect(screen.queryByRole("dialog", { name: strings.versions.title })).toBeNull();
		expect(screen.getByRole("dialog", { name: "Conversa (OOC)" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: strings.edit.markLabel })).toHaveFocus();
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

	it.each(["on", "off"])(
		"cuts a name of 60 characters before the sky of the header, ornaments %s",
		async (choice) => {
			localStorage.setItem("rpg.ornaments", choice);
			const name = "As crônicas da casa no fim da rua onde ninguém entra à noite";
			expect(name).toHaveLength(60);
			answerSnapshot({ status: 200, body: { ...snapshot, table: { ...snapshot.table, name } } });
			renderTable();
			const heading = await screen.findByRole("heading", { name });
			expect(heading).toHaveAttribute("title", name);
			// The room is the title's own padding, so its box and the controls stay where they were.
			expect(heading).toHaveClass("truncate", "min-w-0", "flex-1", "table:pr-86");
		},
	);

	it("gives icon-only header buttons their names (below 640px)", async () => {
		answerSnapshot({ status: 200, body: snapshot });
		renderTable();
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();

		expect(screen.getByRole("link", { name: strings.table.backToTables })).toHaveAttribute(
			"href",
			"/mesas",
		);
		expect(screen.getByRole("button", { name: "Mais opções" })).toBeInTheDocument();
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
		expect(within(header).getAllByRole("button").at(-1)).toHaveAccessibleName("Mais opções");
		expect(screen.queryByRole("button", { name: "Convidar" })).toBeNull();

		await userEvent.click(within(header).getByRole("button", { name: "Mais opções" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "Convidar" }));
		expect(await screen.findByRole("dialog", { name: "Convidar para a mesa" })).toBeInTheDocument();
	});
});

describe("TableScreen: what is new in the Conversa (FEED-03, UI-SPEC Não lidas)", () => {
	/** The bodies of every POST /read-cursor. */
	let cursors: unknown[] = [];
	beforeEach(() => {
		cursors = [];
		stubWindowFocus(true);
	});

	async function open() {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			const url = input instanceof Request ? input.url : String(input);
			if (!url.endsWith("/read-cursor")) return Response.json(snapshot);
			const body = JSON.parse(init!.body as string) as { seq: number };
			cursors.push(body);
			return Response.json({ seq: body.seq });
		});
		const store = makeStore();
		renderTable(undefined, store);
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		return store;
	}
	const arrive = (store: ReturnType<typeof makeStore>, ...seqs: number[]) =>
		act(() => {
			const events = seqs.map((seq) =>
				makeEvent({ seq, type: "ooc", seatId: "p1", body: `m${seq}`, chapterNumber: null }),
			);
			store.dispatch(eventsReceived({ tableId: TABLE_ID, events }));
			store.dispatch(syncAdvanced({ tableId: TABLE_ID, through: seqs.at(-1)! }));
		});

	it("narrow window: with the Sheet closed nothing is read, and the header button says it", async () => {
		stubNarrowWindow();
		const store = await open();
		arrive(store, 4);
		const button = screen.getByRole("button", { name: "Conversa (OOC), 1 mensagem nova" });
		const pill = within(button).getByText("1");
		// Below 640px the pill stays, over the icon; from 640px on it follows the name.
		expect(pill).toHaveClass("bg-primary", "absolute", "sm:static");
		expect(pill).not.toHaveClass("hidden");
		expect(button).toHaveClass("relative");
		arrive(store, 5, 6);
		expect(button).toHaveAccessibleName("Conversa (OOC), 3 mensagens novas");
		expect(cursors).toEqual([]);
	});

	it("narrow window: the Sheet on 'Participantes' reads nothing; on the Conversa it does, until it closes", async () => {
		stubNarrowWindow();
		const store = await open();
		arrive(store, 4);
		await userEvent.click(screen.getByRole("button", { name: "Participantes, 0 online" }));
		let sheet = await screen.findByRole("dialog", { name: strings.participants.title });
		const inSheet = () => within(sheet).getAllByRole("tab")[0]!;
		expect(inSheet()).toHaveAccessibleName("Conversa (OOC), 1 mensagem nova");
		await userEvent.click(within(sheet).getByRole("button", { name: strings.common.close }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(cursors).toEqual([]);

		await userEvent.click(screen.getByRole("button", { name: "Conversa (OOC), 1 mensagem nova" }));
		sheet = await screen.findByRole("dialog", { name: "Conversa (OOC)" });
		expect(inSheet()).toHaveAccessibleName("Conversa (OOC)");
		arrive(store, 5);
		expect(inSheet()).toHaveAccessibleName("Conversa (OOC)");
		await userEvent.click(within(sheet).getByRole("button", { name: strings.common.close }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		// Closing it sent what was waiting.
		expect(cursors).toEqual([{ channel: "conversation", seq: 5 }]);
		expect(screen.getByRole("button", { name: "Conversa (OOC)" })).toBeInTheDocument();
		arrive(store, 6);
		expect(
			screen.getByRole("button", { name: "Conversa (OOC), 1 mensagem nova" }),
		).toBeInTheDocument();
	});

	it("wide window: leaving the table sends what was waiting", async () => {
		const store = await open();
		arrive(store, 4, 5);
		expect(screen.getByRole("tab", { name: "Conversa (OOC)" })).toBeInTheDocument();
		expect(cursors).toEqual([]);
		await userEvent.click(screen.getByRole("link", { name: strings.table.backToTables }));
		await waitFor(() => expect(cursors).toEqual([{ channel: "conversation", seq: 5 }]));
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

describe("TableScreen keeps the blocks of a draft (FEED-10)", () => {
	it("leaving the table and coming back brings the blocks, their types, order and texts", async () => {
		const asPlayer: Snapshot = {
			...snapshot,
			mySeatId: "p1",
			seats: makeSeatList([makeSeat(), makeSeat({ id: "p1", role: "player", displayName: "Ana" })]),
		};
		const store = makeStore();
		store.dispatch(connectionChanged("open"));
		answerSnapshot({ status: 200, body: asPlayer });
		const router = renderTable(undefined, store);
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		const boxes = () =>
			screen
				.getAllByRole<HTMLTextAreaElement>("textbox", { name: /, bloco \d de \d$/ })
				.map((box) => [box.getAttribute("aria-label"), box.value]);

		await userEvent.type(
			screen.getByRole("textbox", { name: "O que sua personagem faz?" }),
			"Abro a porta.",
		);
		await userEvent.click(screen.getByRole("button", { name: "Adicionar ação ou fala" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "Fala" }));
		await userEvent.keyboard("Tem alguém aí?");
		await userEvent.click(
			screen.getByRole("button", { name: "Mover fala para cima, bloco 2 de 2" }),
		);
		const written = [
			["Fala, bloco 1 de 2", "Tem alguém aí?"],
			["Ação, bloco 2 de 2", "Abro a porta."],
		];
		expect(boxes()).toEqual(written);

		await act(() => router.navigate("/mesas"));
		expect(screen.getByTestId("tables-screen")).toBeInTheDocument();
		await act(() => router.navigate(`/mesa/${TABLE_ID}`));
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		expect(boxes()).toEqual(written);
	});
});

describe("TableScreen with an answer in progress (FEED-11)", () => {
	const ana = makeSeat({ id: "p1", role: "player", displayName: "Ana" });
	const bia = makeSeat({ id: "p2", role: "player", displayName: "Bia" });
	const speech = makeEvent({ seq: 4, type: "speech", seatId: "p2", body: "Oi?", createdAt: 3 });
	const talk = makeEvent({ seq: 5, type: "ooc", seatId: "p2", body: "Que horas?", createdAt: 4 });
	const asAna: Snapshot = {
		...snapshot,
		mySeatId: "p1",
		seats: makeSeatList([makeSeat(), ana, bia]),
		story: {
			chapterNumber: 1,
			page: makePage([makeEvent({ seq: 3, body: NARRATION, createdAt: 2 }), speech]),
		},
		conversation: makePage([talk]),
		headSeq: 5,
	};
	const bands = () =>
		screen
			.queryAllByRole("button", { name: "Cancelar resposta" })
			.map((cancel) => cancel.parentElement!.textContent);
	const feed = () => screen.getByRole("log", { name: strings.table.feedLabel });
	const talks = () => screen.getByRole("log", { name: "Conversa da mesa" });
	const answerTo = (list: HTMLElement, name: string) =>
		userEvent.click(within(list).getByRole("button", { name: `Responder a ${name}` }));
	const box = () => screen.getByRole("textbox", { name: "O que sua personagem faz?" });

	async function open(fetched?: () => Promise<Response>, table = asAna) {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = input instanceof Request ? input.url : String(input);
			if (url.endsWith("/messages") && fetched) return fetched();
			return new Response(JSON.stringify(table), { status: 200 });
		});
		const store = makeStore();
		store.dispatch(connectionChanged("open"));
		const router = renderTable(undefined, store);
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		return { store, router };
	}

	it.each(["a press on the background", "Esc"])(
		"narrow window: %s closes only the menu of a held message, and the Sheet stays (D-12)",
		async (way) => {
			stubNarrowWindow();
			await open();
			await userEvent.click(screen.getByRole("button", { name: "Conversa (OOC)" }));
			const sheet = await screen.findByRole("dialog", { name: "Conversa (OOC)" });
			const message = within(sheet).getByText("Que horas?").closest("article")!;
			const touch = { pointerType: "touch", clientX: 50, clientY: 50 };
			fireEvent.pointerDown(message, touch);
			const menu = await screen.findByRole("menu", { name: "Opções da mensagem" });
			fireEvent.pointerUp(message, touch);
			if (way === "Esc") {
				await userEvent.keyboard("{Escape}");
			} else {
				const backdrop = document.querySelector('[data-slot="message-backdrop"]')!;
				fireEvent.pointerDown(backdrop, touch);
				fireEvent.pointerUp(backdrop, touch);
				fireEvent.click(backdrop);
			}
			await waitFor(() => expect(menu).not.toBeInTheDocument());
			expect(sheet).toBeInTheDocument();
			await waitFor(() => expect(message).toHaveFocus());
		},
	);

	it("one in the story and one in the Conversa live side by side, and survive leaving the table", async () => {
		const { router } = await open();
		await answerTo(feed(), "Bia");
		await userEvent.type(box(), "Aceno.");
		await answerTo(talks(), "Bia");
		const both = ["Respondendo a Bia“Oi?”", "Respondendo a BiaQue horas?"];
		expect(bands()).toEqual(both);

		await userEvent.click(screen.getByRole("tab", { name: /^Participantes/ }));
		expect(bands()).toEqual(both.slice(0, 1));
		await userEvent.click(screen.getByRole("tab", { name: /^Conversa/ }));
		expect(bands()).toEqual(both);

		await act(() => router.navigate("/mesas"));
		expect(bands()).toEqual([]);
		await act(() => router.navigate(`/mesa/${TABLE_ID}`));
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		expect(bands()).toEqual(both);
		expect(box()).toHaveValue("Aceno.");
	});

	it("the answer to a whisper comes back whole: blocks, order, lock and notice", async () => {
		const secret = makeEvent({
			seq: 4,
			type: "speech",
			seatId: "p2",
			body: "Psiu.",
			createdAt: 3,
			audience: { kind: "whisper", to: ["p1"] },
		});
		const page = makePage([makeEvent({ seq: 3, body: NARRATION, createdAt: 2 }), secret]);
		const { router } = await open(undefined, {
			...asAna,
			story: { chapterNumber: 1, page },
		});
		const story = () => within(box().closest("form")!);
		const box = () => screen.getAllByRole("textbox", { name: /O que sua personagem|, bloco/ })[0]!;
		const seen = () => ({
			bands: bands(),
			para: story()
				.getAllByRole("button", { name: /^Para quem vai a mensagem: / })
				.map((button) => [button.textContent, button.getAttribute("aria-disabled")]),
			notice: story().getByRole("status").textContent,
			blocks: story()
				.getAllByRole<HTMLTextAreaElement>("textbox")
				.map((block) => [block.getAttribute("aria-label"), block.value]),
		});

		await userEvent.click(story().getByRole("button", { name: "Para quem vai a mensagem: Todos" }));
		await userEvent.click(screen.getByRole("checkbox", { name: "Bea Mestre" }));
		await userEvent.keyboard("{Escape}");
		await userEvent.type(box(), "Escuto.");
		await userEvent.click(story().getByRole("button", { name: "Adicionar ação ou fala" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "Fala" }));
		await userEvent.keyboard("Quem?");
		await answerTo(feed(), "Bia");
		const before = {
			bands: ["Respondendo a Bia“Psiu.”"],
			para: [["Para: Bia", "true"]],
			notice: "Agora Bia vai receber o que você já escreveu.",
			blocks: [
				["Ação, bloco 1 de 2", "Escuto."],
				["Fala, bloco 2 de 2", "Quem?"],
			],
		};
		expect(seen()).toEqual(before);

		await act(() => router.navigate("/mesas"));
		expect(screen.getByTestId("tables-screen")).toBeInTheDocument();
		await act(() => router.navigate(`/mesa/${TABLE_ID}`));
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		expect(seen()).toEqual(before);
	});

	it("coming from another table, nothing is said about the answer until its people are known", async () => {
		const { store, router } = await open();
		await answerTo(feed(), "Bia");
		await act(() => router.navigate("/mesas"));
		act(() => void store.dispatch(openTable.pending("request", TABLE_ID.replace(/^6/, "7"))));
		let answerSnapshot: (response: Response) => void = () => {};
		vi.spyOn(globalThis, "fetch").mockImplementation(
			() => new Promise((resolve) => (answerSnapshot = resolve)),
		);
		act(() => void store.dispatch(connectionChanged("connecting")));
		await act(() => router.navigate(`/mesa/${TABLE_ID}`));
		expect(await screen.findByTestId("feed-skeleton")).toBeInTheDocument();
		expect(bands()).toEqual([]);
		expect(screen.queryByRole("alert")).toBeNull();
		await act(async () => answerSnapshot(new Response(JSON.stringify(asAna), { status: 200 })));
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		expect(bands()).toEqual(["Respondendo a Bia“Oi?”"]);
	});

	it("during the send, 'Responder' of another message changes nothing; after it, it works", async () => {
		let answerPost: (response: Response) => void = () => {};
		await open(() => new Promise((resolve) => (answerPost = resolve)));
		await answerTo(feed(), "Bia");
		await userEvent.type(box(), "Aceno.{Enter}");
		const other = within(feed()).getByRole("button", { name: "Responder a Bea" });
		expect(other).toHaveAttribute("aria-disabled", "true");
		await userEvent.click(other);
		expect(bands()).toEqual(["Respondendo a Bia“Oi?”"]);
		// The Conversa is another composer.
		await answerTo(talks(), "Bia");
		expect(bands()).toHaveLength(2);

		const event = makeEvent({ seq: 6, type: "action", seatId: "p1", body: "Aceno.", createdAt: 5 });
		await act(async () => answerPost(new Response(JSON.stringify({ event }), { status: 201 })));
		expect(bands()).toEqual(["Respondendo a BiaQue horas?"]);
		await userEvent.click(other);
		expect(bands()[0]).toBe(`Respondendo a Bea${NARRATION}`);
	});

	it("rereading a closed session, no message offers to be answered", async () => {
		const { store } = await open();
		expect(within(feed()).getAllByRole("button", { name: /^Responder/ })).toHaveLength(2);
		act(() => {
			const chapters = makeChapterList([makeChapter({ openedAt: 2, closedAt: 9 })], 2);
			store.dispatch(chaptersUpdated({ tableId: TABLE_ID, chapters }));
		});
		expect(within(feed()).queryByRole("button", { name: /^Responder/ })).toBeNull();
	});
});

describe("TableScreen when the session closes with an edit open (UI-SPEC Edição)", () => {
	it("the footer and the box both say it, and reopening gives both back", async () => {
		const store = makeStore();
		store.dispatch(connectionChanged("open"));
		answerSnapshot({ status: 200, body: snapshot });
		renderTable(undefined, store);
		const push = (revision: number, closedAt: number | null) =>
			act(() => {
				const chapters = makeChapterList([makeChapter({ openedAt: 2, closedAt })], revision);
				store.dispatch(chaptersUpdated({ tableId: TABLE_ID, chapters }));
			});
		const box = () => screen.getByRole("textbox", { name: strings.edit.boxLabel });
		const { edit } = strings;

		await userEvent.click(await screen.findByRole("button", { name: edit.button }));
		await userEvent.type(box(), " Nada.");
		push(2, 9);
		expect(screen.getByText(/^A Sessão 1 foi encerrada\./)).toBeInTheDocument();
		expect(box()).toHaveValue(`${NARRATION} Nada.`);
		expect(box()).toHaveAttribute("readonly");
		expect(screen.queryByRole("button", { name: edit.button })).toBeNull();

		push(3, null);
		expect(storyBox()).toBeInTheDocument();
		expect(box()).not.toHaveAttribute("readonly");
		expect(screen.getByRole("button", { name: edit.save })).toBeEnabled();

		push(4, 10);
		await userEvent.click(screen.getByRole("button", { name: "Fechar edição" }));
		expect(screen.getByText(NARRATION)).toBeInTheDocument();
		push(5, null);
		expect(screen.getByRole("button", { name: edit.button })).toBeInTheDocument();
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
		// This was the GM: "Convidar" and "Encerrar Sessão 1" left with the seat.
		await expectOnlyOrnamentsInMenu();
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

describe("TableScreen of who dropped and of who did not (FEED-08 backstop)", () => {
	const lists = () => screen.getAllByRole("log").map((log) => log.innerHTML);
	const ana = AWAY_SEATS.find((seat) => seat.id === "ana")!;

	/** Ana's screen before the drop, and the room with everything that happens after it. */
	async function openBefore(ending: "reopened" | "next") {
		const room = fakeRoom({ seats: AWAY_SEATS, viewer: ana, pageSize: 5 });
		const before = playBefore(room);
		const body = { ...room.snapshot(), table: snapshot.table };
		const headSeq = room.headSeq();
		const store = makeStore();
		store.dispatch(connectionOpened(Date.now()));
		answerSnapshot({ status: 200, body });
		renderTable(undefined, store);
		expect(await screen.findByText("A porta range.")).toBeInTheDocument();
		room.pushes.length = 0;
		playWhileAway(room, before, ending);
		return { room, store, headSeq };
	}

	/** Pages the test lets go one by one. */
	function holdPages(room: FakeRoom) {
		const held: (() => void)[] = [];
		vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
			const url = new URL(input instanceof Request ? input.url : String(input), location.href);
			if (!url.pathname.endsWith("/events")) throw new Error(`unexpected request ${url.href}`);
			const page = room.catchUp(Number(url.searchParams.get("after")));
			return new Promise((resolve) => held.push(() => resolve(Response.json(page))));
		});
		return held;
	}

	it.each(["reopened", "next"] as const)(
		"session %s: the same messages, and 'Conectado de novo.' only after the last page",
		async (ending) => {
			// The same instant for both screens, so the times they write are the same.
			vi.spyOn(Date, "now").mockReturnValue(Date.now());
			const stayed = await openBefore(ending);
			for (const push of stayed.room.pushes) {
				act(() => {
					stayed.store.dispatch(
						push.type === "chapters"
							? chaptersUpdated({ tableId: TABLE_ID, chapters: push.chapters })
							: eventsReceived({ tableId: TABLE_ID, events: push.events }),
					);
				});
			}
			const expected = lists();
			expect(expected).toHaveLength(2);
			expect(expected[0]).toContain("Amanhece.");
			cleanup();

			const consoleError = vi.spyOn(console, "error");
			const { room, store, headSeq } = await openBefore(ending);
			act(() => void store.dispatch(connectionLost(Date.now() - 10_000)));
			const held = holdPages(room);
			const { dispatch, getState } = store;
			const sync = startSync({ tableId: TABLE_ID, dispatch, getState, onRefused: vi.fn() });
			const pages = Math.ceil((room.headSeq() - headSeq) / 5);
			expect(pages).toBeGreaterThan(2);
			for (let i = 0; i < pages; i++) {
				await waitFor(() => expect(held).toHaveLength(i + 1));
				expect(screen.getByTestId("connection-banner")).toHaveTextContent(
					strings.connection.reconnecting,
				);
				await act(async () => held[i]!());
			}
			expect(await screen.findByText(strings.connection.reconnected)).toBeInTheDocument();
			expect(lists()).toEqual(expected);
			// React says it here when two rows have the same key.
			expect(consoleError).not.toHaveBeenCalled();
			sync.stop();
		},
	);
});

describe("TableScreen: the GM opens the next session from the list (Phase 2 D-16)", () => {
	it("D4 warns about the open one; giving up returns the focus to the rail's button", async () => {
		answerSnapshot({ status: 200, body: snapshot });
		renderTable();
		expect(await screen.findByText(NARRATION)).toBeInTheDocument();
		const railButton = screen.getByRole("button", { name: /^Sessões/ });
		await userEvent.click(railButton);
		await userEvent.click(screen.getByRole("button", { name: "Abrir Sessão 2" }));
		const dialog = await screen.findByRole("dialog", { name: "Abrir Sessão 2?" });
		expect(screen.queryByRole("navigation", { name: "Sessões da mesa" })).toBeNull();

		await userEvent.click(within(dialog).getByRole("button", { name: "Continuar na Sessão 1" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		await waitFor(() => expect(railButton).toHaveFocus());
		expect(screen.getByText(NARRATION)).toBeInTheDocument();
	});
});

describe("TableScreen reading any session (FEED-06, Phase 2 D-13)", () => {
	const OLD = "O começo de tudo.";
	const NOW = "Três sessões depois.";
	const chapters = [
		makeChapter({ number: 1, title: "O porão", openedAt: 2, closedAt: 5 }),
		makeChapter({ number: 2, openedAt: 5, closedAt: 8 }),
		makeChapter({ number: 3, openedAt: 8 }),
	];
	const table = makeSnapshot({
		table: snapshot.table,
		mySeatId: "p1",
		seats: makeSeatList([makeSeat(), makeSeat({ id: "p1", role: "player", displayName: "Ana" })]),
		chapters: makeChapterList(chapters, 5),
		headSeq: 30,
		story: {
			chapterNumber: 3,
			page: makePage([makeEvent({ seq: 30, body: NOW, chapterNumber: 3 })]),
		},
	});
	const oldPage = makePage([
		makeEvent({ seq: 3, body: OLD, createdAt: 3 }),
		makeEvent({ seq: 4, type: "chapter.closed", createdAt: 5 }),
	]);
	const currentPage = table.story!.page;

	const railButton = () => screen.getByRole("button", { name: /^Sessões/ });
	const feedLog = () => screen.getByRole("log", { name: strings.table.feedLabel });
	const list = () => screen.queryByRole("navigation", { name: "Sessões da mesa" });

	/** Answers the snapshot, and each session page with `pages` in order. */
	function answer(...pages: (Response | "offline" | Promise<Response>)[]) {
		const asked: string[] = [];
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = input instanceof Request ? input.url : String(input);
			if (url.endsWith(SNAPSHOT_PATH)) return new Response(JSON.stringify(table));
			asked.push(url.slice(url.indexOf("/chapters/")));
			const page = pages.shift();
			if (page === undefined || page === "offline") throw new TypeError("Failed to fetch");
			return page;
		});
		return asked;
	}
	const ok = (body: unknown) => new Response(JSON.stringify(body));

	async function openTable3(store = makeStore()) {
		store.dispatch(connectionChanged("open"));
		renderTable(undefined, store);
		expect(await screen.findByText(NOW)).toBeInTheDocument();
		return store;
	}
	async function choose(title: string) {
		await userEvent.click(railButton());
		await userEvent.click(within(list()!).getByTitle(title));
	}

	it("the rail says which session is on screen, and sits between the header and the feed", async () => {
		answer();
		await openTable3();
		expect(railButton()).toHaveAccessibleName("Sessões. Você está lendo a Sessão 3, aberta");
		expect(railButton()).toHaveTextContent("3");
		expect(railButton()).toHaveAttribute("aria-expanded", "false");
		const conversation = screen.getByRole("log", { name: "Conversa da mesa" });
		const back = screen.getByRole("link", { name: strings.table.backToTables });
		for (const [before, after] of [
			[back, railButton()],
			[railButton(), feedLog()],
			[feedLog(), conversation],
		] as const) {
			expect(before.compareDocumentPosition(after)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
		}
		await userEvent.click(railButton());
		expect(railButton()).toHaveAttribute("aria-expanded", "true");
		// The open list comes right after its button: Tab goes in, and from there to the feed.
		expect(railButton().compareDocumentPosition(list()!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
		expect(list()!.compareDocumentPosition(feedLog())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
	});

	it("a player rereads Sessão 1 from its beginning and goes back to the current one", async () => {
		let release: (response: Response) => void = () => {};
		const asked = answer(new Promise((resolve) => (release = resolve)), ok(currentPage));
		await openTable3();
		await choose("Sessão 1: O porão");

		// The list closed, the feed loads and the composer's place already says where the person is.
		await waitFor(() => expect(list()).toBeNull());
		expect(screen.getByTestId("feed-skeleton")).toBeInTheDocument();
		expect(screen.queryByText(NOW)).toBeNull();
		expect(screen.getByText("Você está lendo a Sessão 1, já encerrada.")).toBeInTheDocument();
		expect(railButton()).toHaveAccessibleName(
			"Sessões. Você está lendo a Sessão 1: O porão, encerrada",
		);

		await act(async () => release(ok(oldPage)));
		expect(await screen.findByText(OLD)).toBeInTheDocument();
		expect(screen.getByText(/^Sessão 1 começou · /)).toBeInTheDocument();
		expect(feedLog()).toHaveFocus();

		await userEvent.click(screen.getByRole("button", { name: "Ir para a Sessão 3" }));
		expect(await screen.findByText(NOW)).toBeInTheDocument();
		expect(screen.queryByText(OLD)).toBeNull();
		expect(feedLog()).toHaveFocus();
		expect(asked).toEqual(["/chapters/1/events?from=start", "/chapters/3/events"]);
	});

	describe("'Ir para o fim' with the end not loaded (Phase 2.1)", () => {
		const LAST = "O fim da Sessão 1.";
		const firstPage = makePage([makeEvent({ seq: 3, body: OLD, createdAt: 3 })], {
			hasMoreAfter: true,
		});
		const lastPage = makePage([makeEvent({ seq: 25, body: LAST, createdAt: 4 })], {
			hasMoreBefore: true,
		});
		const goToEnd = () => screen.getByRole("button", { name: "Ir para o fim" });
		let layout: ReturnType<typeof fakeListLayout>;
		beforeEach(() => {
			// Every row fills the screen, so no list asks for its next page by itself.
			layout = fakeListLayout(400, () => 1000);
		});
		afterEach(() => layout.restore());

		/** Sessão 1 on screen, and its last page on the way until `release`. */
		async function pressInOne(...more: Response[]) {
			let release: (response: Response) => void = () => {};
			const asked = answer(ok(firstPage), new Promise((resolve) => (release = resolve)), ...more);
			await openTable3();
			await choose("Sessão 1: O porão");
			expect(await screen.findByText(OLD)).toBeInTheDocument();
			await userEvent.click(goToEnd());
			expect(asked).toEqual(["/chapters/1/events?from=start", "/chapters/1/events"]);
			return { asked, release: () => act(async () => release(ok(lastPage))) };
		}

		it("the story goes to its end and the Conversa does not move", async () => {
			const { release } = await pressInOne();
			const talk = screen.getByRole("log", { name: "Conversa da mesa" });
			talk.scrollTop = 100;
			fireEvent.scroll(talk);
			const at = talk.scrollTop;
			await release();
			expect(screen.getByText(LAST)).toBeInTheDocument();
			expect(feedLog().scrollTop).toBe(feedLog().scrollHeight - 400);
			expect(talk.scrollTop).toBe(at);
		});

		it("another session chosen meanwhile: the answer changes nothing", async () => {
			const { release } = await pressInOne(ok(currentPage));
			await userEvent.click(screen.getByRole("button", { name: "Ir para a Sessão 3" }));
			expect(await screen.findByText(NOW)).toBeInTheDocument();
			await release();
			expect(screen.getByText(NOW)).toBeInTheDocument();
			expect(screen.queryByText(LAST)).toBeNull();
			expect(screen.queryByRole("button", { name: "Indo para o fim…" })).toBeNull();
		});

		it("the table left meanwhile: the answer changes nothing", async () => {
			const store = makeStore();
			let release: (response: Response) => void = () => {};
			answer(ok(firstPage), new Promise((resolve) => (release = resolve)));
			await openTable3(store);
			await choose("Sessão 1: O porão");
			expect(await screen.findByText(OLD)).toBeInTheDocument();
			await userEvent.click(goToEnd());
			await userEvent.click(screen.getByRole("link", { name: strings.table.backToTables }));
			expect(await screen.findByTestId("tables-screen")).toBeInTheDocument();
			const before = store.getState().table;
			expect(before.storyEnd.status).toBe("idle");
			await act(async () => release(ok(lastPage)));
			expect(store.getState().table).toBe(before);
		});
	});

	it("does not take the focus of somebody who went on to write while the session loaded", async () => {
		let release: (response: Response) => void = () => {};
		answer(new Promise((resolve) => (release = resolve)));
		await openTable3();
		await choose("Sessão 2");
		const box = screen.getByRole("textbox", { name: "Mensagem na Conversa" });
		await userEvent.click(box);
		await act(async () => release(ok(makePage())));
		expect(await screen.findByText("Nenhuma mensagem nesta sessão.")).toBeInTheDocument();
		expect(box).toHaveFocus();
	});

	it("a failure explains itself, keeps the footer, and 'Tentar de novo' reads it again", async () => {
		const asked = answer("offline", ok(oldPage));
		await openTable3();
		await choose("Sessão 1: O porão");
		expect(
			await screen.findByRole("heading", { name: "Não foi possível carregar esta sessão" }),
		).toBeInTheDocument();
		expect(screen.getByText("Verifique sua internet e tente de novo.")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Ir para a Sessão 3" })).toBeInTheDocument();

		await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
		expect(await screen.findByText(OLD)).toBeInTheDocument();
		expect(feedLog()).toHaveFocus();
		expect(asked).toHaveLength(2);
	});

	it("stays on the old session when the GM opens a new one, with the way to it", async () => {
		answer(ok(oldPage));
		const store = await openTable3();
		await choose("Sessão 1: O porão");
		expect(await screen.findByText(OLD)).toBeInTheDocument();
		const next = [...chapters.slice(0, 2), { ...chapters[2]!, closedAt: 40 }];
		act(() => {
			store.dispatch(
				chaptersUpdated({
					tableId: TABLE_ID,
					chapters: makeChapterList([...next, makeChapter({ number: 4, openedAt: 40 })], 6),
				}),
			);
		});
		expect(screen.getByText(OLD)).toBeInTheDocument();
		expect(screen.getByText("Você está lendo a Sessão 1, já encerrada.")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Ir para a Sessão 4" })).toBeInTheDocument();
	});

	it("without connection the rail stays, with only its icon, and its list explains it", async () => {
		answerSnapshot("offline", { status: 200, body: table });
		renderTable();
		await expectOffline();
		expect(railButton()).toHaveAccessibleName("Sessões");
		expect(railButton()).toHaveTextContent("");
		await userEvent.click(railButton());
		expect(within(list()!).getByRole("alert")).toHaveTextContent(
			"Não foi possível carregar as sessões.",
		);
		await userEvent.click(within(list()!).getByRole("button", { name: "Tentar de novo" }));
		expect(await within(list()!).findAllByRole("listitem")).toHaveLength(3);
	});

	it("a table that is not there has no rail", async () => {
		answerSnapshot({ status: 404, body: { error: "not_member" } });
		renderTable();
		await expectNotFound();
		expect(screen.queryByRole("button", { name: /^Sessões/ })).toBeNull();
	});
});
