import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { tokenKey } from "@/platform/browser";
import { getMe, getMyTables } from "@/services/api";
import { getLastTableId } from "@/services/prefs";
import { makeStore } from "@/store/store";
import { strings } from "@/strings";
import { readAppMenu } from "@/test/menu";
import { StartGate } from "./StartGate";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, getMe: vi.fn(), getMyTables: vi.fn() };
});

vi.mock("@/services/prefs", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/prefs")>();
	return { ...actual, getLastTableId: vi.fn() };
});

const getMeMock = vi.mocked(getMe);
const getMyTablesMock = vi.mocked(getMyTables);
const getLastTableIdMock = vi.mocked(getLastTableId);

function renderGate() {
	const router = createMemoryRouter(
		[
			{ path: "/", element: <StartGate /> },
			{ path: "/entrar", element: <p data-testid="join-screen" /> },
			{ path: "/criar", element: <p data-testid="create-screen" /> },
			{ path: "/mesas", element: <p data-testid="tables-screen" /> },
			{ path: "/mesa/:tableId", element: <p data-testid="table-screen" /> },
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

function knownDevice() {
	localStorage.setItem(tokenKey(location.host), "stored-token");
	getMeMock.mockResolvedValue({ deviceId: "dev-bea", displayName: "Bea" });
}

beforeEach(() => {
	getMeMock.mockReset();
	getMyTablesMock.mockReset();
	getLastTableIdMock.mockReset();
	getLastTableIdMock.mockReturnValue(null);
});

describe("StartGate (UI-SPEC first-open tree)", () => {
	it("shows S1 'Vamos jogar?' on a device without a name, focusing 'Entrar com código'", async () => {
		renderGate();

		expect(await screen.findByRole("heading", { name: strings.welcome.title })).toBeInTheDocument();
		const join = screen.getByRole("link", { name: new RegExp(strings.welcome.joinTitle) });
		expect(join).toHaveFocus();
		expect(join).toHaveAttribute("href", "/entrar");
		expect(
			screen.getByRole("link", { name: new RegExp(strings.welcome.createTitle) }),
		).toHaveAttribute("href", "/criar");
		expect(getMeMock).not.toHaveBeenCalled();
		expect(getMyTablesMock).not.toHaveBeenCalled();
	});

	it("reopens the last table (D-13), marking the navigation as coming from the start", async () => {
		knownDevice();
		getLastTableIdMock.mockReturnValue("table-9");
		const router = renderGate();

		expect(await screen.findByTestId("table-screen")).toBeInTheDocument();
		expect(router.state.location.pathname).toBe("/mesa/table-9");
		expect(router.state.location.state).toEqual({ fromStart: true });
		expect(getMyTablesMock).not.toHaveBeenCalled();
	});

	it("goes to S4 'Minhas mesas' when the device has tables but no last table", async () => {
		knownDevice();
		getMyTablesMock.mockResolvedValue({
			tables: [{ tableId: "t1", tableName: "A Sala Escura", role: "gm", joinedAt: 1 }],
			moved: [],
		});
		const router = renderGate();

		expect(await screen.findByTestId("tables-screen")).toBeInTheDocument();
		expect(router.state.location.pathname).toBe("/mesas");
	});

	it("shows S1 when the device has a name but no tables", async () => {
		knownDevice();
		getMyTablesMock.mockResolvedValue({ tables: [], moved: [] });
		const router = renderGate();

		expect(await screen.findByRole("heading", { name: strings.welcome.title })).toBeInTheDocument();
		await waitFor(() => expect(getMyTablesMock).toHaveBeenCalled());
		expect(router.state.location.pathname).toBe("/");
	});

	it("a table whose seat went to another device does not count as one (Phase 2 D-22)", async () => {
		knownDevice();
		getMyTablesMock.mockResolvedValue({
			tables: [],
			moved: [{ tableId: "t1", tableName: "A Sala Escura", movedAt: 1 }],
		});
		const router = renderGate();

		expect(await screen.findByRole("heading", { name: strings.welcome.title })).toBeInTheDocument();
		expect(router.state.location.pathname).toBe("/");
	});

	it("shows 'Conectando…' instead of an empty window while the identity check hangs (WR-58)", async () => {
		localStorage.setItem(tokenKey(location.host), "stored-token");
		getMeMock.mockReturnValue(new Promise(() => {}));
		renderGate();

		expect(await screen.findByRole("status")).toHaveTextContent(strings.start.connecting);
	});

	it("has the ⋯ on 'Conectando…' too, outside what the screen reader announces (Phase 2.2 D-04)", async () => {
		localStorage.setItem(tokenKey(location.host), "stored-token");
		getMeMock.mockReturnValue(new Promise(() => {}));
		renderGate();

		const status = await screen.findByRole("status");
		expect(within(status).queryByRole("button")).toBeNull();
		expect(status).toHaveTextContent(/^Conectando…$/);
		expect(screen.getAllByRole("button")).toHaveLength(1);
		expect(await readAppMenu(userEvent.setup())).toEqual(["Enfeites"]);
	});
});
