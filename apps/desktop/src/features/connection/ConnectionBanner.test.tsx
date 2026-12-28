import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
	RECONNECT_FAILED_AFTER_MS,
	RECONNECT_GRACE_MS,
	RECONNECTED_NOTICE_MS,
	type Seat,
	type Snapshot,
} from "@rpg/core";
import { Provider } from "react-redux";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Composer } from "@/features/composer/Composer";
import {
	connectionChanged,
	connectionLost,
	connectionOpened,
	type ConnectionStatus,
	retryRequested,
} from "@/store/connectionSlice";
import { makeStore, type AppStore } from "@/store/store";
import { catchUpApplied, snapshotLoaded } from "@/store/tableSlice";
import { ConnectionBanner } from "./ConnectionBanner";
import { makeCatchUpPage, makeEvent, makeSeat, makeSeatList, makeSnapshot } from "@/test/fixtures";

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const seats: Seat[] = [
	makeSeat(),
	makeSeat({ id: "p1", role: "player", displayName: "Ana", joinedAt: 2 }),
];
const snapshot: Snapshot = makeSnapshot({
	table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
	mySeatId: "p1",
	seats: makeSeatList(seats),
});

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

/** Advances fake time inside act, so React commits the re-render that schedules the next mark. */
async function advance(ms: number) {
	await act(async () => {
		await vi.advanceTimersByTimeAsync(ms);
	});
}

/** A table that was open and just dropped. */
function droppedStore() {
	const store = makeStore();
	store.dispatch(connectionOpened(Date.now()));
	store.dispatch(connectionLost(Date.now()));
	return store;
}

describe("ConnectionBanner", () => {
	it("renders nothing while connected", () => {
		const store = makeStore();
		store.dispatch(connectionOpened(Date.now()));
		renderBanner(store);
		expect(screen.queryByTestId("connection-banner")).not.toBeInTheDocument();
	});

	it("a drop that comes back within 3 s never shows the band", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const store = droppedStore();
		renderBanner(store);
		expect(screen.queryByTestId("connection-banner")).not.toBeInTheDocument();

		await advance(1000);
		act(() => {
			store.dispatch(connectionOpened(Date.now()));
		});
		expect(screen.queryByTestId("connection-banner")).not.toBeInTheDocument();
		await advance(RECONNECT_GRACE_MS + RECONNECTED_NOTICE_MS);
		expect(screen.queryByTestId("connection-banner")).not.toBeInTheDocument();
	});

	it("says the connection dropped only once the drop lasts RECONNECT_GRACE_MS", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const store = droppedStore();
		renderBanner(store);
		expect(screen.queryByTestId("connection-banner")).not.toBeInTheDocument();

		await advance(RECONNECT_GRACE_MS);
		const banner = screen.getByTestId("connection-banner");
		expect(banner).toHaveTextContent(RECONNECTING);
		expect(banner).toHaveClass("bg-warning-surface", "text-warning-foreground");
		expect(screen.queryByRole("button", { name: "Tentar agora" })).not.toBeInTheDocument();
	});

	it("after 30 s offers 'Tentar agora', which calls the reconnect callback", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const store = droppedStore();
		const onRetry = renderBanner(store);

		await advance(RECONNECT_GRACE_MS);
		expect(screen.getByTestId("connection-banner")).toHaveTextContent(RECONNECTING);
		await advance(RECONNECT_FAILED_AFTER_MS - RECONNECT_GRACE_MS);
		expect(screen.getByTestId("connection-banner")).toHaveTextContent(FAILED);
		const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
		await user.click(screen.getByRole("button", { name: "Tentar agora" }));
		expect(onRetry).toHaveBeenCalledTimes(1);
	});

	it("'Tentar agora' never brings the grace back: the band stays", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const store = droppedStore();
		renderBanner(store);
		await advance(RECONNECT_GRACE_MS);
		await advance(RECONNECT_FAILED_AFTER_MS - RECONNECT_GRACE_MS);
		expect(screen.getByTestId("connection-banner")).toHaveTextContent(FAILED);

		act(() => {
			store.dispatch(retryRequested(Date.now()));
		});
		expect(screen.getByTestId("connection-banner")).toHaveTextContent(RECONNECTING);
	});

	it("shows 'Conectado de novo.' for 3 s after a drop that was shown, then nothing", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const store = droppedStore();
		renderBanner(store);
		await advance(RECONNECT_GRACE_MS);
		act(() => {
			store.dispatch(connectionOpened(Date.now()));
		});
		expect(screen.getByTestId("connection-banner")).toHaveTextContent(RECONNECTED);

		await advance(RECONNECTED_NOTICE_MS + 100);
		expect(screen.queryByTestId("connection-banner")).not.toBeInTheDocument();
	});

	it("while pages arrive still says 'Conexão perdida…', and never how much was missed", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const store = droppedStore();
		store.dispatch(snapshotLoaded(snapshot));
		renderBanner(store);
		await advance(RECONNECT_GRACE_MS);
		const events = [1, 2, 3].map((seq) => makeEvent({ seq, body: `#${seq}` }));
		act(() => {
			store.dispatch(catchUpApplied({ tableId: TABLE_ID, page: makeCatchUpPage({ events }) }));
		});
		expect(screen.getByTestId("connection-banner").textContent).toBe(RECONNECTING);

		act(() => {
			store.dispatch(connectionOpened(Date.now()));
		});
		expect(screen.getByTestId("connection-banner").textContent).toBe(RECONNECTED);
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
			<TooltipProvider>
				<Composer tableId={TABLE_ID} />
			</TooltipProvider>
		</Provider>,
	);
	return store;
}

const box = () => screen.getByRole("textbox");
const sendButton = () => screen.getByRole("button", { name: "Enviar mensagem" });

describe("Composer without a connection", () => {
	it("keeps 'Enviar' on during the grace, then disables it and swaps the hint, keeping the text", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const store = renderComposer("loaded-open");
		const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
		await user.type(box(), "Abro a porta devagar.");
		expect(sendButton()).toBeEnabled();
		expect(screen.getByText(KEY_HINT)).toBeInTheDocument();

		act(() => {
			store.dispatch(connectionLost(Date.now()));
		});
		expect(sendButton()).toBeEnabled();
		expect(screen.getByText(KEY_HINT)).toBeInTheDocument();

		await advance(RECONNECT_GRACE_MS);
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
		expect(
			screen.queryByRole("button", { name: "Adicionar ação ou fala" }),
		).not.toBeInTheDocument();
		expect(screen.queryByText("Narração")).not.toBeInTheDocument();
	});
});
