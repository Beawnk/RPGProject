import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Seat, Snapshot } from "@rpg/core";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { copyText } from "@/lib/clipboard";
import { ApiError, createRecovery, getRecovery } from "@/services/api";
import { makeStore } from "@/store/store";
import { presenceChanged, snapshotLoaded } from "@/store/tableSlice";
import { ParticipantsPanel } from "./ParticipantsPanel";
import { makeSeat, makeSeatList, makeSnapshot } from "@/test/fixtures";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, createRecovery: vi.fn(), getRecovery: vi.fn() };
});
vi.mock("@/lib/clipboard", () => ({ copyText: vi.fn() }));

const getRecoveryMock = vi.mocked(getRecovery);
const createRecoveryMock = vi.mocked(createRecovery);
const copyTextMock = vi.mocked(copyText);

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const seat = (id: string, displayName: string, role: Seat["role"] = "player"): Seat =>
	makeSeat({ id, role, displayName });

function setup(seats: Seat[], online: string[], mySeatId: string, loaded = true) {
	const store = makeStore();
	if (loaded) {
		const snapshot: Snapshot = makeSnapshot({
			table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
			mySeatId,
			seats: makeSeatList(seats),
		});
		store.dispatch(snapshotLoaded(snapshot));
		store.dispatch(presenceChanged({ tableId: TABLE_ID, online }));
	}
	render(
		<Provider store={store}>
			<TooltipProvider>
				<ParticipantsPanel />
			</TooltipProvider>
		</Provider>,
	);
	return store;
}

const rows = () => screen.getAllByTestId("participant-row");

describe("ParticipantsPanel (D-14, D-15)", () => {
	it("shows the title, the online summary and the GM and players sections", () => {
		setup([seat("gm", "Bea", "gm"), seat("p1", "Ana")], ["gm"], "gm");
		expect(screen.getByRole("heading", { name: "Participantes" })).toBeInTheDocument();
		expect(screen.getByText("1 de 2 online")).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "Mestre" })).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "Jogadores (1)" })).toBeInTheDocument();
	});

	it("orders players online first, then by name", () => {
		setup(
			[seat("gm", "Bea", "gm"), seat("p1", "Caio"), seat("p2", "Ana"), seat("p3", "Bruno")],
			["p1"],
			"gm",
		);
		expect(rows().map((row) => row.querySelector(".sr-only")?.textContent)).toEqual([
			"Bea (você), mestre, offline",
			"Caio, jogador, online",
			"Ana, jogador, offline",
			"Bruno, jogador, offline",
		]);
		expect(screen.getByRole("heading", { name: "Jogadores (3)" })).toBeInTheDocument();
	});

	it("dims offline seats without lowering the name's contrast", () => {
		setup([seat("gm", "Bea", "gm"), seat("p1", "Ana")], ["gm"], "gm");
		const [gmRow, anaRow] = rows();
		expect(gmRow).toHaveAttribute("data-online", "true");
		expect(within(gmRow!).getByTestId("presence-dot")).toHaveClass("bg-presence-online");
		expect(within(gmRow!).getByTestId("participant-avatar")).not.toHaveClass("opacity-50");

		expect(anaRow).toHaveAttribute("data-online", "false");
		const dot = within(anaRow!).getByTestId("presence-dot");
		expect(dot).toHaveClass("border-2", "border-muted-foreground");
		expect(dot).not.toHaveClass("bg-presence-online");
		expect(within(anaRow!).getByTestId("participant-avatar")).toHaveClass("opacity-50");
		const name = within(anaRow!).getByTitle("Ana");
		expect(name).toHaveClass("text-muted-foreground");
		expect(within(name).getByText("Ana")).toHaveClass("truncate");
		expect(name.className).not.toMatch(/opacity/);
	});

	it("marks the own seat with (você)", () => {
		setup([seat("gm", "Bea", "gm"), seat("p1", "Ana")], ["gm", "p1"], "p1");
		const anaRow = rows()[1]!;
		expect(within(anaRow).getByTitle("Ana")).toHaveTextContent("Ana (você)");
		expect(within(rows()[0]!).queryByText("(você)", { exact: false })).not.toBeInTheDocument();
	});

	it("isolates the name, so a right-to-left one never moves the text around it (IN-01)", () => {
		setup([seat("gm", "Bea", "gm"), seat("p1", "דנה")], ["gm", "p1"], "p1");
		const name = within(rows()[1]!).getByTitle("דנה");
		expect(name.querySelector("bdi")).toHaveTextContent(/^דנה$/);
		expect(name).toHaveTextContent("דנה (você)");
	});

	it("a repeated name has its number, which is never cut (WR-04)", () => {
		setup([seat("gm", "Bea", "gm"), seat("p1", "Ana"), seat("p2", "Ana")], [], "gm");
		const second = within(rows()[2]!).getByTitle("Ana (2)");
		expect(second).toHaveTextContent(/^Ana \(2\)$/);
		expect(within(second).getByText("(2)")).toHaveClass("shrink-0");
		expect(screen.getByText("Ana (2), jogador, offline")).toHaveClass("sr-only");
	});

	it("gives each row its screen-reader text", () => {
		setup([seat("gm", "Bea", "gm"), seat("p1", "Ana"), seat("p2", "Caio")], ["gm", "p2"], "p2");
		expect(screen.getByText("Bea, mestre, online")).toHaveClass("sr-only");
		expect(screen.getByText("Ana, jogador, offline")).toHaveClass("sr-only");
		expect(screen.getByText("Caio (você), jogador, online")).toHaveClass("sr-only");
	});

	it("tells the GM of an empty table to invite the group", () => {
		setup([seat("gm", "Bea", "gm")], ["gm"], "gm");
		expect(screen.getByText("1 de 1 online")).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "Jogadores (0)" })).toBeInTheDocument();
		expect(screen.getByText("Nenhum jogador ainda.")).toBeInTheDocument();
		expect(
			screen.getByText("Use Convidar, no menu ⋯ do canto de cima, para chamar o grupo."),
		).toBeInTheDocument();
	});

	it("shows only 'Nenhum jogador ainda.' to someone who is not the GM", () => {
		// A seat list where the viewer is not the GM and no player seat is listed (e.g. mid-update).
		setup([seat("gm", "Bea", "gm")], [], "p9");
		expect(screen.getByText("Nenhum jogador ainda.")).toBeInTheDocument();
		expect(screen.queryByText(/Use Convidar/)).not.toBeInTheDocument();
	});

	it("an inactive seat is in no list and in no number (Phase 2 D-23)", () => {
		const left = makeSeat({ id: "p2", role: "player", displayName: "Marina", status: "inactive" });
		setup([seat("gm", "Bea", "gm"), seat("p1", "Ana"), left], ["gm", "p2"], "gm");
		expect(screen.getByText("1 de 2 online")).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "Jogadores (1)" })).toBeInTheDocument();
		expect(rows()).toHaveLength(2);
		expect(screen.queryByText(/Marina/)).toBeNull();
		expect(screen.queryByRole("button", { name: "Opções de Marina" })).toBeNull();
	});

	it("shows three row skeletons while the table opens", () => {
		setup([], [], "gm", false);
		expect(screen.getByTestId("participants-skeleton").children).toHaveLength(3);
		expect(screen.queryByText(/online/)).not.toBeInTheDocument();
	});
});

describe("the GM gives a player their seat back (D3, ACCS-05)", () => {
	const seats = [seat("gm", "Bea", "gm"), seat("p1", "Ana"), seat("p2", "Caio")];
	const code = { code: "K7M3QX", createdAt: 1, expiresAt: 2 };
	const optionsOf = (name: string) => screen.getByRole("button", { name: `Opções de ${name}` });

	async function openDialog() {
		const user = userEvent.setup();
		setup(seats, ["gm"], "gm");
		await user.click(optionsOf("Ana"));
		await user.click(await screen.findByRole("menuitem", { name: "Gerar código de recuperação" }));
		return { user, dialog: await screen.findByRole("dialog") };
	}

	beforeEach(() => {
		getRecoveryMock.mockReset().mockResolvedValue({ recovery: null });
		createRecoveryMock.mockReset().mockResolvedValue(code);
		copyTextMock.mockReset().mockResolvedValue(true);
	});

	it("only the GM has the options, and only on the rows of players", () => {
		setup(seats, ["gm"], "gm");
		expect(
			screen.getAllByRole("button").map((button) => button.getAttribute("aria-label")),
		).toEqual(["Opções de Ana", "Opções de Caio"]);
	});

	it("a player has none, not even on the own row", () => {
		setup(seats, ["gm"], "p1");
		expect(screen.queryByRole("button")).toBeNull();
	});

	it("explains, makes the code of that seat and shows it to be copied", async () => {
		const { user, dialog } = await openDialog();
		expect(dialog).toHaveAccessibleName("Código de recuperação de Ana");
		expect(dialog).toHaveAccessibleDescription(
			"Use quando Ana trocar de computador ou perder o acesso. O código vale uma vez, por 24 horas, e só devolve o lugar de Ana nesta mesa.",
		);
		expect(dialog).toHaveTextContent("No aparelho antigo, Ana perde o lugar nesta mesa.");
		expect(getRecoveryMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, "p1");

		await user.click(await within(dialog).findByRole("button", { name: "Gerar código" }));
		expect(createRecoveryMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, "p1");
		expect(await within(dialog).findByText("K7M-3QX")).toBeInTheDocument();
		expect(within(dialog).queryByRole("button", { name: "Gerar código" })).toBeNull();
		await user.click(within(dialog).getByRole("button", { name: "Copiar código" }));
		expect(copyTextMock).toHaveBeenCalledExactlyOnceWith("K7M-3QX");
	});

	it("the message to copy names the player and the table on screen", async () => {
		getRecoveryMock.mockResolvedValue({ recovery: code });
		const { user, dialog } = await openDialog();
		await user.click(
			await within(dialog).findByRole("button", { name: "Copiar mensagem para Ana" }),
		);
		expect(copyTextMock).toHaveBeenCalledExactlyOnceWith(
			expect.stringMatching(/^Ana, abre o app .* seu lugar na mesa "A Sala Escura" /),
		);
	});

	it("shows the code that is already active, and gives the focus back when it closes", async () => {
		getRecoveryMock.mockResolvedValue({ recovery: code });
		const { user, dialog } = await openDialog();
		expect(await within(dialog).findByText("K7M-3QX")).toBeInTheDocument();
		expect(createRecoveryMock).not.toHaveBeenCalled();
		await user.keyboard("{Escape}");
		await waitFor(() => expect(optionsOf("Ana")).toHaveFocus());
	});

	it("a code that could not be read is never silently replaced", async () => {
		getRecoveryMock.mockRejectedValueOnce(new ApiError("network"));
		const { user, dialog } = await openDialog();
		const retry = await within(dialog).findByRole("button", { name: "Tentar de novo" });
		expect(within(dialog).queryByRole("button", { name: "Gerar código" })).toBeNull();
		getRecoveryMock.mockResolvedValue({ recovery: code });
		await user.click(retry);
		expect(await within(dialog).findByText("K7M-3QX")).toBeInTheDocument();
	});

	it("a failure to make the code shows in the dialog, and the button works again", async () => {
		createRecoveryMock.mockRejectedValueOnce(new ApiError("network"));
		const { user, dialog } = await openDialog();
		await user.click(await within(dialog).findByRole("button", { name: "Gerar código" }));
		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Não foi possível atualizar o código. Tente de novo.",
		);
		await user.click(within(dialog).getByRole("button", { name: "Gerar código" }));
		expect(await within(dialog).findByText("K7M-3QX")).toBeInTheDocument();
		expect(within(dialog).queryByRole("alert")).toBeNull();
	});
});
