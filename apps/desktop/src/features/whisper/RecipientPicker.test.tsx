import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Seat } from "@rpg/core";
import { Provider } from "react-redux";
import { describe, expect, it } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { recipientsChosen, replyStarted } from "@/store/composerSlice";
import { makeStore } from "@/store/store";
import { seatsUpdated, snapshotLoaded } from "@/store/tableSlice";
import { makeSeat, makeSeatList, makeSnapshot } from "@/test/fixtures";
import { RecipientPicker } from "./RecipientPicker";

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const player = (id: string, displayName: string) =>
	makeSeat({ id, role: "player", displayName, joinedAt: 2 });
const gm = makeSeat();
const marina = player("marina", "Marina");
const bia = player("bia", "Bia");
const caio = player("caio", "Caio");

const QUESTION = "Quem vê esta mensagem?";
const GM_SEES_ALL = "O mestre vê todos os sussurros da mesa.";

function setup(mySeatId: string, seats: Seat[] = [gm, marina, bia, caio], disabled = false) {
	const store = makeStore();
	store.dispatch(
		snapshotLoaded(
			makeSnapshot({
				table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
				mySeatId,
				seats: makeSeatList(seats),
			}),
		),
	);
	render(
		<Provider store={store}>
			<TooltipProvider>
				<RecipientPicker tableId={TABLE_ID} channel="story" disabled={disabled} />
			</TooltipProvider>
		</Provider>,
	);
	const chosen = () => store.getState().composer.recipients[TABLE_ID]?.story ?? [];
	return { store, chosen, user: userEvent.setup() };
}

const button = () => screen.getByRole("button", { name: /^Para quem vai a mensagem: / });
const popover = () => screen.getByRole("dialog", { name: QUESTION });
const box = (name: string) => within(popover()).getByRole("checkbox", { name });
const everyone = () => within(popover()).getByRole("button", { name: "Todos" });

describe("RecipientPicker (UI-SPEC Para:)", () => {
	it("starts at 'Para: Todos', without the way back", () => {
		setup("gm");
		expect(button()).toHaveTextContent(/^Para: Todos$/);
		expect(button()).toHaveAccessibleName("Para quem vai a mensagem: Todos");
		expect(screen.queryByRole("button", { name: "Voltar para Todos" })).toBeNull();
	});

	it("tells two people with the same name apart, in the list and in the button (WR-04)", async () => {
		const { user, chosen } = setup("gm", [gm, player("ana-1", "Ana"), player("ana-2", "Ana")]);
		await user.click(button());
		await user.click(box("Ana (2)"));
		expect(chosen()).toEqual(["ana-2"]);
		expect(button()).toHaveTextContent(/^Para: Ana \(2\)$/);
	});

	it("lists everybody but me, the GM first with the badge, as a group with its question", async () => {
		const { user } = setup("marina");
		await user.click(button());
		expect(within(popover()).getByRole("group", { name: QUESTION })).toBeInTheDocument();
		expect(everyone()).toHaveAttribute("aria-pressed", "true");
		const rows = within(popover()).getAllByRole("checkbox");
		expect(rows.map((row) => row.closest("label")?.textContent.trim())).toEqual([
			"Bea Mestre",
			"Bia",
			"Caio",
		]);
		expect(rows.every((row) => row.getAttribute("aria-checked") === "false")).toBe(true);
	});

	it("each choice counts at once: one, two and three people", async () => {
		const { user, chosen } = setup("gm");
		await user.click(button());
		await user.click(box("Marina"));
		expect(chosen()).toEqual(["marina"]);
		expect(everyone()).toHaveAttribute("aria-pressed", "false");
		expect(screen.getByText("Marina", { selector: "button bdi" })).toBeInTheDocument();
		await user.click(box("Bia"));
		await user.click(box("Caio"));
		expect(chosen()).toEqual(["marina", "bia", "caio"]);

		await user.keyboard("{Escape}");
		expect(button()).toHaveTextContent(/^Para: Marina \+2$/);
		// D-02: the Tooltip and the accessible name always list everybody.
		expect(button()).toHaveAccessibleName("Para quem vai a mensagem: Marina, Bia e Caio");
	});

	it("shows both names for two people", async () => {
		const { user } = setup("gm");
		await user.click(button());
		await user.click(box("Marina"));
		await user.click(box("Bia"));
		await user.keyboard("{Escape}");
		expect(button()).toHaveTextContent(/^Para: Marina e Bia$/);
	});

	it("goes back to the table with 'Todos', by unticking the last one, or with the X", async () => {
		const { user, chosen } = setup("gm");
		await user.click(button());
		await user.click(box("Marina"));
		await user.click(everyone());
		expect(chosen()).toEqual([]);
		expect(box("Marina")).toHaveAttribute("aria-checked", "false");

		await user.click(box("Bia"));
		await user.click(box("Bia"));
		expect(chosen()).toEqual([]);
		expect(everyone()).toHaveAttribute("aria-pressed", "true");

		await user.click(box("Caio"));
		await user.keyboard("{Escape}");
		await user.click(screen.getByRole("button", { name: "Voltar para Todos" }));
		expect(chosen()).toEqual([]);
		expect(button()).toHaveTextContent(/^Para: Todos$/);
		expect(button()).toHaveFocus();
	});

	it("tells a player, and only a player, that the GM sees every whisper (D-01)", async () => {
		const { user } = setup("marina");
		await user.click(button());
		expect(within(popover()).getByText(GM_SEES_ALL)).toBeInTheDocument();
	});

	it("does not tell the GM about themselves", async () => {
		const { user } = setup("gm");
		await user.click(button());
		expect(screen.queryByText(GM_SEES_ALL)).toBeNull();
	});

	it("is off while nobody else is at the table, and the Tooltip says why", async () => {
		const { user } = setup("gm", [gm, makeSeat({ ...marina, status: "inactive" })]);
		expect(button()).toHaveAttribute("aria-disabled", "true");
		await user.click(button());
		expect(screen.queryByRole("dialog")).toBeNull();
		await user.unhover(button());
		await user.hover(button());
		expect(await screen.findByRole("tooltip")).toHaveTextContent(
			"Ainda não tem ninguém para receber um sussurro.",
		);
	});

	it("asks for someone when the only person chosen left, and never says 'Todos' (D-23)", async () => {
		const { store, chosen, user } = setup("gm");
		await user.click(button());
		await user.click(box("Marina"));
		await user.keyboard("{Escape}");
		const left = [gm, { ...marina, status: "inactive" as const }, bia, caio];
		act(() => {
			store.dispatch(seatsUpdated({ tableId: TABLE_ID, seats: makeSeatList(left, 2) }));
		});
		expect(button()).toHaveTextContent(/^Para: escolha alguém$/);
		expect(button()).toHaveAccessibleName("Para quem vai a mensagem: escolha alguém");
		expect(button()).toHaveClass("border-destructive");

		await user.click(button());
		expect(everyone()).toHaveAttribute("aria-pressed", "false");
		expect(within(popover()).queryByRole("checkbox", { name: "Marina" })).toBeNull();
		await user.click(box("Bia"));
		expect(chosen()).toEqual(["bia"]);
		await user.keyboard("{Escape}");
		expect(button()).toHaveTextContent(/^Para: Bia$/);
		expect(button()).not.toHaveClass("border-destructive");
	});

	it("scrolls inside 320px with a full table: 6 people", async () => {
		const others = Array.from({ length: 6 }, (_, i) => player(`p${i}`, `Jogador ${i}`));
		const { user } = setup("gm", [gm, ...others]);
		await user.click(button());
		const rows = within(popover()).getAllByRole("checkbox");
		expect(rows).toHaveLength(6);
		expect(rows[0]!.closest("div")).toHaveClass("max-h-80", "overflow-y-auto");
	});
});

describe("RecipientPicker: 36px of drawing (Phase 2.1, 'Tamanho dos botões')", () => {
	const back = () => screen.getByRole("button", { name: "Voltar para Todos" });

	it("leaves both buttons at the size of the component, 8px apart", () => {
		const { store } = setup("marina");
		act(
			() =>
				void store.dispatch(recipientsChosen({ tableId: TABLE_ID, channel: "story", to: ["bia"] })),
		);
		expect(button()).toHaveClass("h-9");
		expect(button()).not.toHaveClass("h-11");
		expect(back()).toHaveClass("size-9");
		expect(back()).not.toHaveClass("size-11");
		// Each takes 4px past its drawing from a finger at most, so 8px keeps the two apart.
		expect(back().parentElement).toHaveClass("gap-2");
	});

	it("has the same height with nobody to whisper to", () => {
		setup("marina", [marina]);
		expect(button()).toHaveClass("h-9");
		expect(button()).not.toHaveClass("h-11");
	});
});

describe("RecipientPicker while a message is being sent (Phase 2.1 'Enviando')", () => {
	it("turns off the control and the way back to everyone", () => {
		const { store } = setup("marina", undefined, true);
		act(
			() =>
				void store.dispatch(recipientsChosen({ tableId: TABLE_ID, channel: "story", to: ["bia"] })),
		);
		expect(button()).toBeDisabled();
		expect(screen.getByRole("button", { name: "Voltar para Todos" })).toBeDisabled();
	});
});

describe("RecipientPicker while the message answers a whisper (Phase 2.1 D-10)", () => {
	const REASON = "A resposta a um sussurro vai só para quem está nele.";
	const everybody = [gm, marina, bia, caio, player("dora", "Dora")];

	/** Dora answers a whisper of Marina to her and to `to`. */
	function answering(to: string[], disabled = false) {
		const view = setup("dora", everybody, disabled);
		const original = {
			seq: 7,
			seatId: "marina",
			audience: { kind: "whisper" as const, to: ["dora", ...to] },
			chapterNumber: 1,
		};
		act(() => {
			view.store.dispatch(
				replyStarted({
					tableId: TABLE_ID,
					channel: "story",
					reply: { original, excerpt: "Psiu", textSeq: 7 },
					reader: { seats: everybody, mySeatId: "dora" },
				}),
			);
		});
		return view;
	}

	it("says who is in it and why, without the arrow and without the way back", () => {
		answering(["bia"]);
		expect(button()).toHaveTextContent(/^Para: Marina e Bia$/);
		expect(button()).toHaveAccessibleName(`Para quem vai a mensagem: Marina e Bia. ${REASON}`);
		expect(button().querySelector("svg.lucide-lock")).not.toBeNull();
		expect(button().querySelector("svg.lucide-chevron-down")).toBeNull();
		expect(screen.queryByRole("button", { name: "Voltar para Todos" })).toBeNull();
	});

	it("does not open by click, Enter or Space, and still takes the focus", async () => {
		const { user } = answering(["bia"]);
		expect(button()).toHaveAttribute("aria-disabled", "true");
		expect(button()).toBeEnabled();
		expect(button()).toHaveClass("cursor-default");
		expect(button().className).not.toMatch(/(^| )opacity-/);
		await user.click(button());
		expect(screen.queryByRole("dialog")).toBeNull();
		await user.unhover(button());
		act(() => button().blur());
		await user.tab();
		expect(button()).toHaveFocus();
		await user.keyboard("{Enter} ");
		expect(screen.queryByRole("dialog")).toBeNull();
	});

	it("explains itself in the Tooltip, to the keyboard too", async () => {
		const { user } = answering(["bia"]);
		await user.tab();
		expect(await screen.findByRole("tooltip")).toHaveTextContent(REASON);
	});

	it("with three people or more the button is short and its name has everybody", () => {
		answering(["bia", "caio"]);
		expect(button()).toHaveTextContent(/^Para: Marina \+2$/);
		expect(button()).toHaveAccessibleName(
			`Para quem vai a mensagem: Marina, Bia e Caio. ${REASON}`,
		);
	});

	it("follows who leaves, and with nobody left asks for someone, never the table", () => {
		const { store } = answering(["bia"]);
		const leave = (revision: number, ...ids: string[]) =>
			act(() => {
				const now = everybody.map((seat) =>
					ids.includes(seat.id) ? { ...seat, status: "inactive" as const } : seat,
				);
				store.dispatch(seatsUpdated({ tableId: TABLE_ID, seats: makeSeatList(now, revision) }));
			});
		leave(2, "marina");
		expect(button()).toHaveTextContent(/^Para: Bia$/);
		leave(3, "marina", "bia");
		expect(button()).toHaveTextContent(/^Para: escolha alguém$/);
		expect(button()).toHaveClass("border-destructive");
		expect(button()).toHaveAttribute("aria-disabled", "true");
	});

	it("looks the same while the message is being sent: the names have to be read", () => {
		answering(["bia"], true);
		expect(button()).toBeEnabled();
	});
});
