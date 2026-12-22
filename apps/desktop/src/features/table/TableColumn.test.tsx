import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PostedMessage } from "@rpg/core";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiError, postMessage } from "@/services/api";
import { connectionChanged } from "@/store/connectionSlice";
import { makeStore, type AppStore } from "@/store/store";
import { presenceChanged, snapshotLoaded } from "@/store/tableSlice";
import { makeSnapshot } from "@/test/fixtures";
import { TableColumn } from "./TableColumn";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, postMessage: vi.fn() };
});

const postMessageMock = vi.mocked(postMessage);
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
				<TableColumn tableId={TABLE_ID} />
			</TooltipProvider>
		</Provider>,
	);

const tab = (name: string) => screen.getByRole("tab", { name });
const box = () => screen.getByRole("textbox", { name: "Mensagem na Conversa" });

beforeEach(() => {
	postMessageMock.mockReset();
});

describe("TableColumn (Phase 2 D-06)", () => {
	it("opens on 'Conversa (OOC)', with who is online in the other tab's label", () => {
		renderColumn(openStore());
		expect(screen.getAllByRole("tab").map((item) => item.textContent)).toEqual([
			"Conversa (OOC)",
			"Participantes · 1",
		]);
		expect(tab("Conversa (OOC)")).toHaveAttribute("aria-selected", "true");
		expect(screen.getByText("(OOC)")).toHaveClass("font-normal", "text-muted-foreground");
		expect(screen.getByRole("log", { name: "Conversa da mesa" })).toBeInTheDocument();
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
		expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeEnabled();
	});

	it("leaves room for the Sheet's close button only when asked", () => {
		const store = openStore();
		const { unmount } = renderColumn(store);
		expect(screen.getByRole("tablist")).not.toHaveClass("pr-12");
		unmount();
		render(
			<Provider store={store}>
				<TooltipProvider>
					<TableColumn tableId={TABLE_ID} inSheet />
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
