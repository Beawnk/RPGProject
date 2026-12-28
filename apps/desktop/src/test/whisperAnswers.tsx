import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Channel, Seat, TableEvent } from "@rpg/core";
import type { ComponentType } from "react";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ConversationItem } from "@/features/conversation/ConversationItem";
import { MessageItem } from "@/features/feed/MessageItem";
import { ApiError, postMessage } from "@/services/api";
import { connectionChanged } from "@/store/connectionSlice";
import { makeStore } from "@/store/store";
import { seatsUpdated, snapshotLoaded } from "@/store/tableSlice";
import { makeCurrentEvent, makeEvent, makeSeat, makeSeatList, makeSnapshot } from "./fixtures";

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const player = (id: string, displayName: string) => makeSeat({ id, role: "player", displayName });
const seats: Seat[] = [
	makeSeat(),
	player("ana", "Ana"),
	player("bia", "Bia"),
	player("caio", "Caio"),
	player("marina", "Marina"),
];

/** The messages Ana can answer, by their texts. */
const PUBLIC = "Alguém viu a chave?";
const OF_MARINA = "Só você e eu.";
const OF_BOTH = "Vocês duas e eu.";
const WITH_GM = "Eu, você e a mestra.";
const OF_ALL = "Nós quatro.";

const REASON = "A resposta a um sussurro vai só para quem está nele.";
const notice = (names: string, verb = "vai") =>
	`Agora ${names} ${verb} receber o que você já escreveu.`;

/**
 * FEED-11, Phase 2.1 D-10: the same tests for the story's composer and for the Conversa's, by clicks
 * and keys. What they are about: "Para:" never turns a whisper into a message for the table without
 * a click on "Todos" or on its X. The file that calls it replaces `postMessage` with a mock.
 */
export function describeWhisperAnswers({
	channel,
	Composer,
	box: boxName,
}: {
	channel: Channel;
	Composer: ComponentType<{ tableId: string }>;
	box: string;
}): void {
	const post = vi.mocked(postMessage);
	const type = channel === "story" ? "speech" : "ooc";
	const event = (seq: number, body: string, to: string[] | null): TableEvent =>
		makeEvent({
			seq,
			type,
			seatId: "marina",
			body,
			chapterNumber: channel === "story" ? 1 : null,
			audience: to ? { kind: "whisper", to } : { kind: "table" },
		});
	const events = [
		event(1, PUBLIC, null),
		event(2, OF_MARINA, ["ana"]),
		event(3, OF_BOTH, ["ana", "bia"]),
		event(4, WITH_GM, ["ana", "gm"]),
		event(5, OF_ALL, ["ana", "bia", "caio"]),
	];

	function setup() {
		const store = makeStore();
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
					mySeatId: "ana",
					seats: makeSeatList(seats),
					events,
				}),
			),
		);
		store.dispatch(connectionChanged("open"));
		const Item = channel === "story" ? MessageItem : ConversationItem;
		render(
			<Provider store={store}>
				<TooltipProvider>
					{events.map((item) => (
						<Item key={item.seq} event={makeCurrentEvent(item)} authorName="Marina" />
					))}
					<Composer tableId={TABLE_ID} />
				</TooltipProvider>
			</Provider>,
		);
		const user = userEvent.setup();
		let revision = 1;
		return {
			store,
			user,
			/** "Responder" of the message with this text. */
			answer: (text: string) => {
				const message = screen
					.getAllByRole("article")
					.find((article) => article.textContent.includes(text))!;
				return user.click(within(message).getByRole("button", { name: /^Responder/ }));
			},
			/** Ticks or unticks these people in "Para:". */
			choose: async (...names: string[]) => {
				await user.click(para());
				for (const name of names) await user.click(screen.getByRole("checkbox", { name }));
				await user.keyboard("{Escape}");
			},
			leave: (...ids: string[]) => {
				const now = seats.map((seat) =>
					ids.includes(seat.id) ? { ...seat, status: "inactive" as const } : seat,
				);
				revision += 1;
				act(() => {
					const list = makeSeatList(now, revision);
					store.dispatch(seatsUpdated({ tableId: TABLE_ID, seats: list }));
				});
			},
		};
	}

	const box = () => screen.getByRole("textbox", { name: boxName });
	const para = () => screen.getByRole("button", { name: /^Para quem vai a mensagem: / });
	const everyone = () => screen.queryByRole("button", { name: "Voltar para Todos" });
	const cancel = () => screen.queryByRole("button", { name: "Cancelar resposta" });
	const send = () => screen.getByRole("button", { name: /^Enviar/ });
	const warning = () => screen.queryByRole("status")?.textContent ?? null;

	/** Who "Para:" names, whether it is locked, and what the notice says. */
	function expectPara(names: string, { locked = false, says = null as string | null } = {}) {
		expect(para()).toHaveTextContent(new RegExp(`^Para: ${names.replace("+", "\\+")}$`));
		expect(para().getAttribute("aria-disabled")).toBe(locked ? "true" : null);
		expect(everyone() !== null).toBe(!locked && names !== "Todos");
		expect(warning()).toBe(says);
	}

	describe(`answering a whisper, ${channel} (FEED-11, Phase 2.1 D-10)`, () => {
		beforeEach(() => {
			post.mockReset();
		});

		it("no answer, cancel or change ever opens a whisper to the table (backstop)", async () => {
			const { user, answer } = setup();
			expectPara("Todos");
			await answer(OF_MARINA);
			expectPara("Marina", { locked: true });
			expect(box()).toHaveFocus();
			await user.type(box(), "Segredo");
			await user.click(cancel()!);
			expectPara("Marina");
			expect(box()).toHaveValue("Segredo");
			expect(box()).toHaveFocus();
			await answer(PUBLIC);
			expectPara("Marina");
			const says = notice("Bia");
			await answer(OF_BOTH);
			expectPara("Marina e Bia", { locked: true, says });
			await user.keyboard("{Escape}");
			expect(cancel()).toBeNull();
			expectPara("Marina e Bia", { says });
			await answer(PUBLIC);
			expectPara("Marina e Bia", { says });
			await user.keyboard("{Escape}");
			expectPara("Marina e Bia", { says });
			// Only this click opens it.
			await user.click(everyone()!);
			expectPara("Todos");
			expect(box()).toHaveValue("Segredo");
		});

		it("with nothing written, cancelling gives back what was there before the first whisper", async () => {
			const { user, answer, choose } = setup();
			await answer(OF_MARINA);
			await user.keyboard("{Escape}");
			expectPara("Todos");
			await choose("Caio");
			await answer(OF_MARINA);
			await answer(OF_BOTH);
			expectPara("Marina e Bia", { locked: true });
			await user.type(box(), "  ");
			await user.click(cancel()!);
			expectPara("Caio");
		});

		it("an erased secret stays behind: whoever 'Para:' goes back to gets a new box (Ctrl+Z)", async () => {
			const { user, answer } = setup();
			await answer(OF_MARINA);
			await user.type(box(), "Segredo");
			// jsdom has no undo of its own: what can be seen is that the box that would do it is gone.
			const written = box();
			await user.clear(written);
			await answer(OF_BOTH);
			expect(box()).not.toBe(written);
			expect(box()).toHaveFocus();
			const second = box();
			await user.type(second, "Outro");
			await user.clear(second);
			await user.keyboard("{Escape}");
			expectPara("Todos");
			expect(box()).not.toBe(second);
			expect(box()).toHaveFocus();

			// With something written the box in use stays, and so does "Para:".
			await answer(OF_MARINA);
			const kept = box();
			await user.type(kept, "Segredo");
			await user.keyboard("{Escape}");
			expect(box()).toBe(kept);
			expectPara("Marina");
		});

		it("says who else will read what is written, each name in a bdi, and does not block", async () => {
			const { user, answer, choose } = setup();
			await choose("Caio");
			await user.type(box(), "Segredo");
			await answer(OF_BOTH);
			expectPara("Marina e Bia", { locked: true, says: notice("Marina e Bia", "vão") });
			const line = screen.getByRole("status");
			expect([...line.querySelectorAll("bdi")].map((name) => name.textContent)).toEqual([
				"Marina",
				"Bia",
			]);
			expect(line).toHaveClass("text-warning-foreground");
			expect(line.querySelector("svg.lucide-triangle-alert")).not.toBeNull();
			// Right below the line of the whisper.
			expect(line.previousElementSibling).toHaveTextContent(/^Resposta a um sussurro: /);
			expect(send()).toBeEnabled();
		});

		it("says nothing coming from 'Todos', with nothing written, or when only the GM enters", async () => {
			const { user, answer, choose } = setup();
			await user.type(box(), "Oi");
			await answer(OF_BOTH);
			expectPara("Marina e Bia", { locked: true });
			await user.clear(box());
			await user.keyboard("{Escape}");
			await choose("Marina");
			await answer(OF_BOTH);
			expectPara("Marina e Bia", { locked: true });
			await user.keyboard("{Escape}");
			expectPara("Marina");
			await user.type(box(), "Oi");
			await answer(WITH_GM);
			expectPara("Marina e Bea", { locked: true });
		});

		it("the notice goes with the text, or with a change by hand, and drops who left", async () => {
			const { user, answer, choose, leave } = setup();
			await choose("Caio");
			await user.type(box(), "Segredo");
			await answer(OF_BOTH);
			leave("marina");
			expectPara("Bia", { locked: true, says: notice("Bia") });
			await user.keyboard("{Escape}");
			expectPara("Bia", { says: notice("Bia") });
			await choose("Caio");
			expectPara("Bia e Caio");

			await answer(OF_BOTH);
			await user.clear(box());
			expectPara("Bia", { locked: true });
			await user.type(box(), "De novo");
			expectPara("Bia", { locked: true });
		});

		it("part of the people left: the answer goes to who stayed", async () => {
			const { user, answer, leave } = setup();
			await answer(OF_BOTH);
			leave("marina");
			post.mockResolvedValue({ event: event(9, "Oi", null) });
			await user.type(box(), "Oi{Enter}");
			expect(post.mock.calls[0]![1]).toMatchObject({ to: ["bia"], replyTo: 3 });
		});

		it("everybody left: says it, sends nothing, and cancelling does not open it either", async () => {
			const { user, answer, leave } = setup();
			await answer(OF_BOTH);
			await user.type(box(), "Segredo");
			leave("marina");
			leave("marina", "bia");
			expectPara("escolha alguém", { locked: true });
			expect(para()).toHaveClass("border-destructive");
			expect(screen.getByRole("alert")).toHaveTextContent(
				/^Marina e Bia não estão mais na mesa\. Para escrever para outra pessoa, cancele a resposta\.$/,
			);
			expect(send()).toBeDisabled();
			await user.keyboard("{Enter}");
			expect(post).not.toHaveBeenCalled();

			await user.click(cancel()!);
			expectPara("escolha alguém");
			expect(screen.getByRole("alert")).toHaveTextContent(/volte para Todos\.$/);
			expect(send()).toBeDisabled();
			await user.click(everyone()!);
			expectPara("Todos");
			expect(send()).toBeEnabled();
			expect(box()).toHaveValue("Segredo");
		});

		it("the only one left it: the same sentence, for one person", async () => {
			const { answer, leave } = setup();
			await answer(OF_MARINA);
			leave("marina");
			expect(screen.getByRole("alert")).toHaveTextContent(/^Marina não está mais na mesa\. Para/);
			expect(box()).toHaveAccessibleDescription(/^Marina não está mais na mesa\. Para/);
		});

		it("sends to who is in it; then the band goes and 'Para:' stays, unlocked", async () => {
			const { user, answer } = setup();
			await answer(OF_BOTH);
			expect(para()).toHaveAccessibleName(`Para quem vai a mensagem: Marina e Bia. ${REASON}`);
			expect(box()).toHaveAccessibleDescription(
				"Resposta a um sussurro: só quem está nele e o mestre veem.",
			);
			expect(box()).toHaveClass("border-dashed");
			expect(send()).toHaveAccessibleName("Enviar sussurro");
			post.mockResolvedValue({ event: event(9, "Combinado.", null) });
			await user.type(box(), "Combinado.{Enter}");
			expect(post.mock.calls[0]![1]).toMatchObject({
				channel,
				to: ["bia", "marina"],
				replyTo: 3,
			});
			await waitFor(() => expect(cancel()).toBeNull());
			expectPara("Marina e Bia");
			expect(box()).toHaveValue("");
			expect(box()).toHaveClass("border-dashed");
			expect(box()).toHaveAccessibleDescription("Sussurro: só os selecionados e o mestre veem.");
		});

		it("the notice stays after a failure and goes when the message is sent", async () => {
			const { user, answer, choose } = setup();
			await choose("Marina");
			await user.type(box(), "Segredo");
			await answer(OF_BOTH);
			post.mockRejectedValueOnce(new ApiError("network"));
			await user.keyboard("{Enter}");
			expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível enviar.");
			expectPara("Marina e Bia", { locked: true, says: notice("Bia") });
			post.mockResolvedValueOnce({ event: event(9, "Segredo", null) });
			await user.click(screen.getByRole("button", { name: "Tentar novamente" }));
			await waitFor(() => expectPara("Marina e Bia"));
			expect(post.mock.calls[1]![1].clientCmdId).toBe(post.mock.calls[0]![1].clientCmdId);
		});

		it("while it is being sent, nothing about who gets it changes", async () => {
			const { user, answer } = setup();
			await answer(OF_BOTH);
			post.mockReturnValue(new Promise(() => {}));
			await user.type(box(), "Segredo{Enter}");
			await answer(OF_MARINA);
			fireEvent.keyDown(box(), { key: "Escape" });
			expectPara("Marina e Bia", { locked: true });
			expect(cancel()).toBeDisabled();
		});

		it("without connection, choosing, cancelling and writing go on: only the send is off", async () => {
			const { store, user, answer } = setup();
			act(() => void store.dispatch(connectionChanged("reconnecting")));
			await waitFor(() => expect(box()).toBeEnabled());
			await answer(OF_MARINA);
			await user.type(box(), "Segredo");
			expectPara("Marina", { locked: true });
			expect(box()).toHaveValue("Segredo");
			await waitFor(() => expect(send()).toBeDisabled());
			await user.keyboard("{Escape}");
			expectPara("Marina");
		});

		it("three people or more: the button is short and the line writes every name", async () => {
			const { answer } = setup();
			await answer(OF_ALL);
			expectPara("Marina +2", { locked: true });
			expect(box()).toHaveAccessibleDescription(
				"Resposta a um sussurro: só Marina, Bia, Caio e o mestre veem.",
			);
		});
	});
}
