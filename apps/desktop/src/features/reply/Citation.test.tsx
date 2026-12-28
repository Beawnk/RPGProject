import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { describe, expect, it, vi } from "vitest";
import { makeStore } from "@/store/store";
import { snapshotLoaded } from "@/store/tableSlice";
import { makeCurrentEvent, makeEvent, makeSeat, makeSeatList, makeSnapshot } from "@/test/fixtures";
import { Citation } from "./Citation";
import { JumpContext, type ListJump } from "./jumpContext";

const seats = [makeSeat(), makeSeat({ id: "ana", role: "player", displayName: "Ana" })];
const original = makeEvent({ seq: 2, seatId: "ana", type: "speech", body: "Você falou da chave" });
const answer = makeCurrentEvent({ seq: 7, body: "Falei.", answers: original });

function setup(list: ListJump | null, { event = answer, mySeatId = "gm" } = {}) {
	const store = makeStore();
	store.dispatch(snapshotLoaded(makeSnapshot({ mySeatId, seats: makeSeatList(seats) })));
	return render(
		<Provider store={store}>
			<JumpContext value={list}>
				<Citation event={event} />
			</JumpContext>
		</Provider>,
	);
}
const makeList = () => ({ jump: vi.fn<ListJump["jump"]>() }) satisfies ListJump;

describe("Citation in a list (FEED-11, UI-SPEC A resposta no feed e na Conversa)", () => {
	it("is a button of 32px that says whose message it is, what it says and what a click does", () => {
		setup(makeList());
		const button = screen.getByRole("button");
		expect(button).toHaveAccessibleName(
			"Em resposta a Ana: “Você falou da chave”. Ir para a mensagem",
		);
		expect(button).toHaveClass(
			"h-8",
			"max-w-full",
			"bg-card",
			"border-frame",
			"hover:bg-secondary",
		);
		expect(button.querySelector(".truncate")).toHaveTextContent(/^Ana ?“Você falou da chave”$/);
		expect(button.querySelector("svg.lucide-reply")).toHaveAttribute("aria-hidden", "true");
	});

	it("my own message: 'você'", () => {
		setup(makeList(), { mySeatId: "ana" });
		expect(screen.getByRole("button")).toHaveAccessibleName(
			"Em resposta a você: “Você falou da chave”. Ir para a mensagem",
		);
	});

	it("has the Tooltip 'Ir para a mensagem'", async () => {
		setup(makeList());
		await userEvent.setup().tab();
		expect(screen.getByRole("button")).toHaveFocus();
		expect(await screen.findByRole("tooltip")).toHaveTextContent("Ir para a mensagem");
	});

	it("a click, or Enter, gives the message quoted and the answer it was in", async () => {
		const list = makeList();
		setup(list);
		const user = userEvent.setup();
		await user.click(screen.getByRole("button"));
		expect(list.jump).toHaveBeenCalledExactlyOnceWith(2, 7);
		await user.keyboard("{Enter}");
		expect(list.jump).toHaveBeenCalledTimes(2);
	});

	it("a message that answers nothing draws nothing", () => {
		const { container } = setup(makeList(), { event: makeCurrentEvent({ seq: 7 }) });
		expect(container).toBeEmptyDOMElement();
	});
});

describe("Citation outside a list", () => {
	it("is only text, and promises no jump", () => {
		const { container } = setup(null);
		expect(screen.queryByRole("button")).toBeNull();
		expect(container.querySelector(".sr-only")).toHaveTextContent(
			/^Em resposta a Ana: “Você falou da chave”$/,
		);
	});
});
