import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Seat, Snapshot } from "@rpg/core";
import { Provider } from "react-redux";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Composer } from "@/features/composer/Composer";
import {
	connectionChanged,
	connectionLost,
	connectionOpened,
	type ConnectionStatus,
} from "@/store/connectionSlice";
import { makeStore, type AppStore } from "@/store/store";
import { snapshotLoaded } from "@/store/tableSlice";
import { ConnectionBanner } from "./ConnectionBanner";

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const seats: Seat[] = [
	{ id: "gm", role: "gm", kind: "human", displayName: "Bea", joinedAt: 1 },
	{ id: "p1", role: "player", kind: "human", displayName: "Ana", joinedAt: 2 },
];
const snapshot: Snapshot = {
	table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
	mySeatId: "p1",
	seats,
	events: [],
};

const RECONNECTING = "Conexão perdida. Tentando reconectar…";
const FAILED = "Não foi possível reconectar. Verifique sua internet.";
const RECONNECTED = "Conectado de novo.";
const OFFLINE_HINT = "Sem conexão. Seu texto fica guardado aqui.";
const KEY_HINT = "Enter envia · Shift+Enter pula linha";

afterEach(() => {
	vi.useRealTimers();
});

function renderBanner(store: AppStore, onRetry = vi.fn()) {
	render(
		<Provider store={store}>
			<ConnectionBanner onRetry={onRetry} />
		</Provider>,
	);
	return onRetry;
}

describe("ConnectionBanner", () => {
	it("renders nothing while connected", () => {
		const store = makeStore();
		store.dispatch(connectionOpened(Date.now()));
		renderBanner(store);
		expect(screen.queryByTestId("connection-banner")).not.toBeInTheDocument();
	});

	it("says the connection dropped and that it is trying again", () => {
		const store = makeStore();
		store.dispatch(connectionOpened(Date.now()));
		store.dispatch(connectionLost(Date.now()));
		renderBanner(store);
		const banner = screen.getByTestId("connection-banner");
		expect(banner).toHaveTextContent(RECONNECTING);
		expect(banner).toHaveClass("bg-warning-surface", "text-warning-foreground");
		expect(screen.queryByRole("button", { name: "Tentar agora" })).not.toBeInTheDocument();
	});

	it("after 30 s offers 'Tentar agora', which calls the reconnect callback", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const store = makeStore();
		store.dispatch(connectionOpened(Date.now()));
		store.dispatch(connectionLost(Date.now()));
		const onRetry = renderBanner(store);
		expect(screen.getByTestId("connection-banner")).toHaveTextContent(RECONNECTING);

		await act(async () => {
			await vi.advanceTimersByTimeAsync(30_000);
		});
		expect(screen.getByTestId("connection-banner")).toHaveTextContent(FAILED);
		const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
		await user.click(screen.getByRole("button", { name: "Tentar agora" }));
		expect(onRetry).toHaveBeenCalledTimes(1);
	});

	it("shows 'Conectado de novo.' for 3 s after reconnecting, then nothing", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const store = makeStore();
		store.dispatch(connectionOpened(Date.now()));
		store.dispatch(connectionLost(Date.now()));
		renderBanner(store);
		act(() => {
			store.dispatch(connectionOpened(Date.now()));
		});
		expect(screen.getByTestId("connection-banner")).toHaveTextContent(RECONNECTED);

		await act(async () => {
			await vi.advanceTimersByTimeAsync(3100);
		});
		expect(screen.queryByTestId("connection-banner")).not.toBeInTheDocument();
	});

	it("a first open never says 'Conectado de novo.'", () => {
		const store = makeStore();
		store.dispatch(connectionChanged("connecting"));
		renderBanner(store);
		act(() => {
			store.dispatch(connectionOpened(Date.now()));
		});
		expect(screen.queryByTestId("connection-banner")).not.toBeInTheDocument();
	});
});

function renderComposer(status: ConnectionStatus | "loaded-open", withSnapshot = true) {
	const store = makeStore();
	if (withSnapshot) store.dispatch(snapshotLoaded(snapshot));
	if (status === "loaded-open") store.dispatch(connectionOpened(Date.now()));
	else store.dispatch(connectionChanged(status));
	render(
		<Provider store={store}>
			<Composer tableId={TABLE_ID} />
		</Provider>,
	);
	return store;
}

const box = () => screen.getByRole("textbox");
const sendButton = () => screen.getByRole("button", { name: "Enviar mensagem" });

describe("Composer without a connection", () => {
	it("keeps the typed text, disables 'Enviar' and swaps the hint when the connection drops", async () => {
		const store = renderComposer("loaded-open");
		const user = userEvent.setup();
		await user.type(box(), "Abro a porta devagar.");
		expect(sendButton()).toBeEnabled();
		expect(screen.getByText(KEY_HINT)).toBeInTheDocument();

		act(() => {
			store.dispatch(connectionLost(Date.now()));
		});
		expect(box()).toHaveValue("Abro a porta devagar.");
		expect(box()).toBeEnabled();
		expect(sendButton()).toBeDisabled();
		expect(screen.getByText(OFFLINE_HINT)).toBeInTheDocument();
		expect(screen.queryByText(KEY_HINT)).not.toBeInTheDocument();

		act(() => {
			store.dispatch(connectionOpened(Date.now()));
		});
		expect(box()).toHaveValue("Abro a porta devagar.");
		expect(sendButton()).toBeEnabled();
	});

	it("the text typed while offline stays too", async () => {
		renderComposer("reconnecting");
		const user = userEvent.setup();
		await user.type(box(), "Fico quieta.");
		expect(box()).toHaveValue("Fico quieta.");
		expect(sendButton()).toBeDisabled();
	});

	it("while the table is opening, the box is disabled and says 'Conectando…'", () => {
		renderComposer("connecting");
		expect(box()).toBeDisabled();
		expect(box()).toHaveAttribute("placeholder", "Conectando…");
		expect(sendButton()).toBeDisabled();
	});

	it("before the seat is known, shows only the disabled box (no mode choice yet)", () => {
		renderComposer("connecting", false);
		expect(box()).toBeDisabled();
		expect(box()).toHaveAttribute("placeholder", "Conectando…");
		expect(screen.queryByRole("group", { name: "Tipo de mensagem" })).not.toBeInTheDocument();
		expect(screen.queryByText("Narração")).not.toBeInTheDocument();
	});
});
