import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Chapter } from "@rpg/core";
import { useState } from "react";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { InviteDialog } from "@/features/invite/InviteDialog";
import { ApiError, closeChapter, getInvite } from "@/services/api";
import { makeStore } from "@/store/store";
import { snapshotLoaded } from "@/store/tableSlice";
import {
	makeChapter,
	makeChapterList,
	makeSeat,
	makeSeatList,
	makeSnapshot,
} from "@/test/fixtures";
import { menuLines, readAppMenu } from "@/test/menu";
import { TableMenu } from "./TableMenu";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, closeChapter: vi.fn(), getInvite: vi.fn() };
});

const closeChapterMock = vi.mocked(closeChapter);

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const CHANGE_ERROR = "Não foi possível mudar a sessão. Tente de novo.";
const open = makeChapter({ number: 1 });
const closed = makeChapter({ number: 1, closedAt: 9 });

/** The menu with D1 beside it, as the table screen draws them. */
function Harness() {
	const [inviteOpen, setInviteOpen] = useState(false);
	return (
		<>
			<TableMenu tableId={TABLE_ID} onInvite={() => setInviteOpen(true)} />
			<InviteDialog
				tableId={TABLE_ID}
				tableName="A Sala Escura"
				open={inviteOpen}
				onOpenChange={setInviteOpen}
			/>
		</>
	);
}

const tableWith = (chapters: Chapter[], mySeatId: string) =>
	makeSnapshot({
		mySeatId,
		seats: makeSeatList([makeSeat(), makeSeat({ id: "p1", role: "player", displayName: "Ana" })]),
		chapters: makeChapterList(chapters, 1),
	});

function renderMenu(store: ReturnType<typeof makeStore>) {
	render(
		<Provider store={store}>
			<TooltipProvider>
				<Harness />
			</TooltipProvider>
		</Provider>,
	);
}

function setup(chapters: Chapter[], mySeatId = "gm") {
	const store = makeStore();
	store.dispatch(snapshotLoaded(tableWith(chapters, mySeatId)));
	renderMenu(store);
	return { store, user: userEvent.setup() };
}

const trigger = () => screen.getByRole("button", { name: "Mais opções" });
const confirmation = () => screen.findByRole("alertdialog", { name: "Encerrar a Sessão 1?" });

beforeEach(() => {
	closeChapterMock.mockReset();
	vi.mocked(getInvite).mockReturnValue(new Promise(() => {}));
});

describe("TableMenu (M1, Phase 2 D-16)", () => {
	it.each([
		["a session open", [open]],
		["the last session closed", [closed]],
	])("a player has only 'Enfeites', without a separator, with %s", async (_, chapters) => {
		const { user } = setup(chapters, "p1");
		expect(await readAppMenu(user)).toEqual(["Enfeites"]);
	});

	it("so has anybody while the table has not opened yet", async () => {
		const store = makeStore();
		renderMenu(store);
		expect(await readAppMenu(userEvent.setup())).toEqual(["Enfeites"]);
	});

	it("and anybody whose seat is not in the list", async () => {
		const { user } = setup([open], "somebody-else");
		expect(await readAppMenu(user)).toEqual(["Enfeites"]);
	});

	it("the GM's items enter when the seat is known", async () => {
		const store = makeStore();
		const user = userEvent.setup();
		renderMenu(store);
		expect(await readAppMenu(user)).toEqual(["Enfeites"]);
		act(() => {
			store.dispatch(snapshotLoaded(tableWith([open], "gm")));
		});
		expect(await readAppMenu(user)).toEqual([
			"Convidar",
			"—",
			"Encerrar Sessão 1",
			"—",
			"Enfeites",
		]);
	});

	it("the GM with a session open: 'Convidar', 'Encerrar Sessão 1' in red and 'Enfeites'", async () => {
		const { user } = setup([open]);
		expect(trigger()).toHaveAttribute("aria-haspopup", "menu");
		await user.click(trigger());
		const menu = await screen.findByRole("menu");
		expect(menuLines(menu)).toEqual(["Convidar", "—", "Encerrar Sessão 1", "—", "Enfeites"]);
		expect(within(menu).getByRole("menuitem", { name: "Encerrar Sessão 1" })).toHaveAttribute(
			"data-variant",
			"destructive",
		);
	});

	it.each([
		["the last session is closed", [closed]],
		["the table has no session", []],
	])("the GM has 'Convidar' and 'Enfeites' while %s", async (_, chapters) => {
		const { user } = setup(chapters);
		expect(await readAppMenu(user)).toEqual(["Convidar", "—", "Enfeites"]);
	});

	it("'Convidar' opens D1", async () => {
		const { user } = setup([open]);
		await user.click(trigger());
		await user.click(await screen.findByRole("menuitem", { name: "Convidar" }));
		expect(await screen.findByRole("dialog", { name: "Convidar para a mesa" })).toBeInTheDocument();
	});
});

describe("closing the session from the menu (Phase 2 D-15, D-19)", () => {
	async function openConfirmation(user: ReturnType<typeof userEvent.setup>) {
		await user.click(trigger());
		await user.click(await screen.findByRole("menuitem", { name: "Encerrar Sessão 1" }));
		return confirmation();
	}

	it("asks first, with calm copy and a destructive button; 'Continuar a sessão' sends nothing", async () => {
		const { user } = setup([open]);
		const dialog = await openConfirmation(user);
		expect(dialog).toHaveTextContent(
			"Ninguém escreve mais na história até você abrir a próxima sessão ou reabrir esta. A Conversa continua aberta.",
		);
		expect(within(dialog).getByRole("button", { name: "Encerrar sessão" })).toHaveClass(
			"bg-destructive-strong",
		);
		await user.click(within(dialog).getByRole("button", { name: "Continuar a sessão" }));
		await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
		expect(closeChapterMock).not.toHaveBeenCalled();
		await waitFor(() => expect(trigger()).toHaveFocus());
	});

	it("closes the session, keeps the answer's list and gives the focus back to the menu", async () => {
		closeChapterMock.mockResolvedValue(makeChapterList([closed], 2));
		const { store, user } = setup([open]);
		const dialog = await openConfirmation(user);
		await user.click(within(dialog).getByRole("button", { name: "Encerrar sessão" }));

		await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
		expect(closeChapterMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 1);
		expect(store.getState().table.feed.chapters).toEqual([closed]);
		await waitFor(() => expect(trigger()).toHaveFocus());

		// The page answers clicks again, and the item left with the session.
		await user.click(trigger());
		await screen.findByRole("menu");
		expect(screen.queryByRole("menuitem", { name: "Encerrar Sessão 1" })).toBeNull();
	});

	it("a failure keeps the dialog open with the error, and the second try works", async () => {
		closeChapterMock.mockRejectedValueOnce(new ApiError("network"));
		closeChapterMock.mockResolvedValueOnce(makeChapterList([closed], 2));
		const { store, user } = setup([open]);
		const dialog = await openConfirmation(user);
		await user.click(within(dialog).getByRole("button", { name: "Encerrar sessão" }));

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(CHANGE_ERROR);
		expect(store.getState().table.feed.chapters).toEqual([open]);

		await user.click(within(dialog).getByRole("button", { name: "Encerrar sessão" }));
		await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
		expect(closeChapterMock).toHaveBeenCalledTimes(2);
		expect(store.getState().table.feed.chapters).toEqual([closed]);
	});

	it("while the request runs the button is off, so a second click sends nothing", async () => {
		closeChapterMock.mockReturnValue(new Promise(() => {}));
		const { user } = setup([open]);
		const dialog = await openConfirmation(user);
		const button = within(dialog).getByRole("button", { name: "Encerrar sessão" });
		await user.click(button);
		expect(button).toBeDisabled();
		await user.click(button);
		expect(closeChapterMock).toHaveBeenCalledTimes(1);
	});
});
