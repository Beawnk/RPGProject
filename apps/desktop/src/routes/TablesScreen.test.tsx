import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { deviceIdentitySchema, type MyTable } from "@rpg/core";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tokenKey } from "@/platform/browser";
import { ApiError, apiFetch, setUnauthorizedHandler } from "@/services/api";
import { getLastTableId, setLastTableId } from "@/services/prefs";
import { loadIdentity } from "@/store/identitySlice";
import { installUnauthorizedHandler, makeStore, type AppStore } from "@/store/store";
import { strings } from "@/strings";
import { readAppMenu } from "@/test/menu";
import { TablesScreen } from "./TablesScreen";

const s = strings.tables;
const TABLE: MyTable = {
	tableId: "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e",
	tableName: "A Sala Escura",
	role: "gm",
	joinedAt: 1,
};

type Answer = { status: number; body: unknown } | "offline" | "pending";

function json(status: number, body: unknown): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}

/**
 * Mocks the global fetch: the device is known (GET /api/devices/me) and GET /api/me/tables
 * answers the given answers in order (the last one repeats).
 */
function answerTables(...answers: Answer[]) {
	const queue = [...answers];
	return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
		const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
		if (url.endsWith("/api/devices/me"))
			return json(200, { deviceId: "dev-bea", displayName: "Bea" });
		if (!url.endsWith("/api/me/tables")) throw new Error(`unexpected request ${url}`);
		const answer = queue.length > 1 ? queue.shift()! : queue[0]!;
		if (answer === "offline") throw new TypeError("Failed to fetch");
		if (answer === "pending") return new Promise<Response>(() => {});
		return json(answer.status, answer.body);
	});
}

function renderTables(state?: unknown) {
	const store = makeStore();
	const router = createMemoryRouter(
		[
			{ path: "/", element: <p data-testid="start-screen" /> },
			{ path: "/mesas", element: <TablesScreen /> },
			{ path: "/mesa/:tableId", element: <p data-testid="table-screen" /> },
			{ path: "/entrar", element: <p data-testid="join-screen" /> },
		],
		{ initialEntries: [{ pathname: "/mesas", state }] },
	);
	installUnauthorizedHandler(store, router);
	render(
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>,
	);
	return { store, router };
}

const skeletons = () => document.querySelectorAll('[data-slot="skeleton"]');

beforeEach(() => {
	localStorage.setItem(tokenKey(location.host), "stored-token");
});

afterEach(() => {
	setUnauthorizedHandler(null);
	vi.restoreAllMocks();
});

describe("TablesScreen loading and errors (UI-SPEC S4)", () => {
	it("shows three 64px Skeletons while the list loads", async () => {
		answerTables("pending");
		renderTables();

		await waitFor(() => expect(skeletons()).toHaveLength(3));
		for (const skeleton of skeletons()) expect(skeleton).toHaveClass("h-16");
		expect(screen.getByRole("heading", { name: s.title })).toBeInTheDocument();
	});

	it("explains a failed load and 'Tentar de novo' loads the list again", async () => {
		answerTables("offline", { status: 200, body: { tables: [TABLE], moved: [] } });
		renderTables();

		expect(await screen.findByText(s.loadError)).toBeInTheDocument();
		expect(skeletons()).toHaveLength(0);

		await userEvent.click(screen.getByRole("button", { name: s.retry }));

		expect(await screen.findByRole("link", { name: /A Sala Escura/ })).toHaveAttribute(
			"href",
			`/mesa/${TABLE.tableId}`,
		);
		expect(screen.queryByText(s.loadError)).not.toBeInTheDocument();
	});

	it("shows the notice at the top when the last table could not be reopened (D-13)", async () => {
		answerTables({ status: 200, body: { tables: [TABLE], moved: [] } });
		renderTables({ notice: "lastTableGone" });

		expect(await screen.findByText(s.lastTableGone)).toBeInTheDocument();
		expect(await screen.findByRole("link", { name: /A Sala Escura/ })).toBeInTheDocument();
	});

	it("has no notice on a normal visit", async () => {
		answerTables({ status: 200, body: { tables: [TABLE], moved: [] } });
		renderTables();

		expect(await screen.findByRole("link", { name: /A Sala Escura/ })).toBeInTheDocument();
		expect(screen.queryByText(s.lastTableGone)).not.toBeInTheDocument();
	});
});

describe("TablesScreen after a seat went to another device (ACCS-05, Phase 2 D-22)", () => {
	const MOVED = { tableId: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", tableName: "Mesa do Caio" };
	const fromStart = { notice: "seatMoved", tableId: MOVED.tableId };
	const listWith = (tables: MyTable[], moved = [{ ...MOVED, movedAt: 5 }]) =>
		answerTables({ status: 200, body: { tables, moved } });
	const notice = () => screen.queryByText(/foi para outro aparelho/);

	it("says which table, instead of the generic notice, and the table is not in the list", async () => {
		listWith([TABLE]);
		renderTables(fromStart);

		expect(await screen.findByRole("status")).toHaveTextContent(
			/^Seu lugar na mesa Mesa do Caio foi para outro aparelho\.$/,
		);
		expect(screen.getByRole("status").querySelector("bdi")).toHaveTextContent("Mesa do Caio");
		expect(screen.queryByText(s.lastTableGone)).not.toBeInTheDocument();
		expect(screen.getAllByRole("listitem")).toHaveLength(1);
	});

	it("without any other table it is the welcome screen, as in Phase 1", async () => {
		listWith([]);
		renderTables(fromStart);
		expect(await screen.findByRole("heading", { name: strings.welcome.title })).toBeInTheDocument();
	});

	it("still says it, without the name, when the list could not be loaded", async () => {
		answerTables("offline");
		renderTables(fromStart);
		expect(await screen.findByText(s.loadError)).toBeInTheDocument();
		expect(screen.getByRole("status")).toHaveTextContent(
			/^Seu lugar na mesa foi para outro aparelho\.$/,
		);
	});

	it("the notice is over once this device sits at the table again", async () => {
		listWith([TABLE, { ...MOVED, role: "player", joinedAt: 9 }], []);
		renderTables(fromStart);
		expect(await screen.findByRole("link", { name: /Mesa do Caio/ })).toBeInTheDocument();
		expect(notice()).not.toBeInTheDocument();
	});

	it("a normal visit says nothing about it", async () => {
		listWith([TABLE]);
		renderTables();
		expect(await screen.findByRole("link", { name: /A Sala Escura/ })).toBeInTheDocument();
		expect(notice()).not.toBeInTheDocument();
	});
});

describe("TablesScreen over the sky (Phase 2.2)", () => {
	const appHeader = () => document.querySelector("[data-app-header]");

	it("keeps the notice of the last table clear of the small moon on a narrow screen", async () => {
		answerTables({ status: 200, body: { tables: [TABLE], moved: [] } });
		renderTables({ notice: "lastTableGone" });

		expect(await screen.findByText(s.lastTableGone)).toHaveClass("max-sky:pr-20");
	});

	it("keeps the notice of the moved seat clear of it too", async () => {
		answerTables({ status: 200, body: { tables: [TABLE], moved: [] } });
		renderTables({ notice: "seatMoved", tableId: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d" });

		expect(await screen.findByRole("status")).toHaveClass("max-sky:pr-20");
	});

	it("marks its header for the sky, without a background or a line", async () => {
		answerTables({ status: 200, body: { tables: [TABLE], moved: [] } });
		renderTables();

		expect(await screen.findByRole("link", { name: /A Sala Escura/ })).toBeInTheDocument();
		expect(appHeader()?.tagName).toBe("HEADER");
		// The 1px of the line stays, so nothing moves (D-02).
		expect(appHeader()).toHaveClass("border-b", "border-transparent");
		expect(appHeader()).not.toHaveClass("bg-card");
	});

	it("has no marked header when it shows the welcome screen, and only that screen's ⋯", async () => {
		answerTables({ status: 200, body: { tables: [], moved: [] } });
		renderTables();

		expect(await screen.findByRole("heading", { name: strings.welcome.title })).toBeInTheDocument();
		expect(appHeader()).toBeNull();
		expect(screen.getAllByRole("button", { name: "Mais opções" })).toHaveLength(1);
	});

	it("has the ⋯ as the last control of the header, before and after the name arrives", async () => {
		let release: () => void = () => {};
		const identity = new Promise<void>((resolve) => (release = resolve));
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			if (!String(input).endsWith("/api/devices/me"))
				return json(200, { tables: [TABLE], moved: [] });
			await identity;
			return json(200, { deviceId: "dev-bea", displayName: "Bea" });
		});
		renderTables();
		expect(await screen.findByRole("heading", { name: s.title })).toBeInTheDocument();
		const names = () =>
			within(appHeader() as HTMLElement)
				.getAllByRole("button")
				.map((button) => button.getAttribute("aria-label") ?? button.textContent);
		expect(names()).toEqual(["Mais opções"]);

		release();
		expect(await screen.findByRole("button", { name: "Você: Bea" })).toBeInTheDocument();
		expect(names()).toEqual(["Você: Bea", "Mais opções"]);
		// A long name gives way to the ⋯, instead of pushing it out of a narrow screen.
		expect(screen.getByRole("button", { name: "Você: Bea" })).toHaveClass("min-w-0", "shrink");
		expect(screen.getByRole("button", { name: "Você: Bea" })).not.toHaveClass("shrink-0");
		expect(await readAppMenu(userEvent.setup())).toEqual(["Enfeites"]);
	});
});

describe("unrecognized device (ACCS-04)", () => {
	it("a 401 on the list clears the token and the last table and returns to S1", async () => {
		setLastTableId(TABLE.tableId);
		answerTables({ status: 401, body: { error: "unauthorized" } });
		const { store, router } = renderTables();

		expect(await screen.findByTestId("start-screen")).toBeInTheDocument();
		expect(router.state.location.pathname).toBe("/");
		expect(localStorage.getItem(tokenKey(location.host))).toBeNull();
		expect(getLastTableId()).toBeNull();
		expect(store.getState().identity.status).toBe("anonymous");
	});

	it("keeps the person on the invite screen (S2) while forgetting the device", async () => {
		const store: AppStore = makeStore();
		const router = createMemoryRouter(
			[
				{ path: "/", element: <p data-testid="start-screen" /> },
				{ path: "/entrar", element: <p data-testid="join-screen" /> },
			],
			{ initialEntries: ["/entrar"] },
		);
		installUnauthorizedHandler(store, router);
		vi.spyOn(globalThis, "fetch").mockResolvedValue(json(401, { error: "unauthorized" }));

		await expect(apiFetch("GET", "/api/devices/me", deviceIdentitySchema)).rejects.toEqual(
			new ApiError("unauthorized"),
		);

		await waitFor(() => expect(store.getState().identity.status).toBe("anonymous"));
		expect(router.state.location.pathname).toBe("/entrar");
		expect(localStorage.getItem(tokenKey(location.host))).toBeNull();
	});
});

describe("apiFetch unauthorized handler", () => {
	it.each([
		[404, "not_member"],
		[500, "internal"],
	])("never calls it on a %i answer", async (status, error) => {
		const handler = vi.fn();
		setUnauthorizedHandler(handler);
		vi.spyOn(globalThis, "fetch").mockResolvedValue(json(status, { error }));

		await expect(apiFetch("GET", "/api/me/tables", deviceIdentitySchema)).rejects.toEqual(
			new ApiError(error as "not_member" | "internal"),
		);
		expect(handler).not.toHaveBeenCalled();
	});

	it("calls it once per 401 answer, before throwing unauthorized", async () => {
		const handler = vi.fn();
		setUnauthorizedHandler(handler);
		vi.spyOn(globalThis, "fetch").mockResolvedValue(json(401, { error: "unauthorized" }));

		await expect(apiFetch("GET", "/api/me/tables", deviceIdentitySchema)).rejects.toEqual(
			new ApiError("unauthorized"),
		);
		expect(handler).toHaveBeenCalledTimes(1);
	});

	it("ignores a late 401 for a token that was replaced meanwhile (WR-52)", async () => {
		const handler = vi.fn();
		setUnauthorizedHandler(handler);
		vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
			// A new device was created while this request with the old token was in flight.
			localStorage.setItem(tokenKey(location.host), "new-token");
			return json(401, { error: "unauthorized" });
		});

		await expect(apiFetch("GET", "/api/me/tables", deviceIdentitySchema)).rejects.toEqual(
			new ApiError("unauthorized"),
		);
		expect(handler).not.toHaveBeenCalled();
		expect(localStorage.getItem(tokenKey(location.host))).toBe("new-token");
	});

	it("a slow identity check never clears a token stored after it started (WR-52)", async () => {
		const store = makeStore();
		vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
			localStorage.setItem(tokenKey(location.host), "new-token");
			return json(401, { error: "unauthorized" });
		});

		await store.dispatch(loadIdentity());
		expect(localStorage.getItem(tokenKey(location.host))).toBe("new-token");
	});
});
