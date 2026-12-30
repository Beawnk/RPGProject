import { act, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Citation } from "@/features/reply/Citation";
import { JumpContext, createListJump } from "@/features/reply/jumpContext";
import { makeStore } from "@/store/store";
import { snapshotLoaded } from "@/store/tableSlice";
import { makeCurrentEvent, makeEvent, makeSeat, makeSeatList, makeSnapshot } from "@/test/fixtures";
import { HOLD_MS, HOLD_TOLERANCE_PX } from "./messageAction";
import { MessageArticle } from "./MessageArticle";

const ANA = "Da Ana";
const OLD = "De outra sessão";
const touch = { pointerType: "touch", clientX: 50, clientY: 50 };
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

const seats = [
	makeSeat(),
	makeSeat({ id: "ana", role: "player", displayName: "Ana" }),
	makeSeat({ id: "bia", role: "player", displayName: "Bia" }),
];
const original = makeEvent({ seq: 2, type: "speech", seatId: "bia", body: "Quem vem?" });
/** Ana's screen: her own message has options, one of a session that is not open has none. */
const mine = makeCurrentEvent({ seq: 3, type: "action", seatId: "ana", answers: original });
const past = makeCurrentEvent({ seq: 4, type: "action", seatId: "bia", chapterNumber: 9 });

function setup() {
	const store = makeStore();
	store.dispatch(
		snapshotLoaded(
			makeSnapshot({ mySeatId: "ana", seats: makeSeatList(seats), events: [original] }),
		),
	);
	const list = createListJump();
	const jump = vi.spyOn(list, "jump");
	render(
		<Provider store={store}>
			<TooltipProvider>
				<JumpContext value={list}>
					<MessageArticle event={mine}>
						<p>{ANA}</p>
						<Citation event={mine} />
					</MessageArticle>
					<MessageArticle event={past}>
						<p>{OLD}</p>
					</MessageArticle>
				</JumpContext>
			</TooltipProvider>
		</Provider>,
	);
	return { jump };
}

const text = () => screen.getByText(ANA);
const quote = () => screen.getByRole("button", { name: /Ir para a mensagem$/, hidden: true });
const menu = () => screen.queryByRole("menu");
function release(target: Element) {
	fireEvent.pointerUp(target, touch);
	// The click a browser may send with it.
	fireEvent.click(target, { detail: 1 });
}
/** Whether the browser's own long press menu was refused. */
function menuRefused(target: Element) {
	const event = createEvent.contextMenu(target);
	fireEvent(target, event);
	return event.defaultPrevented;
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("MessageArticle: a finger that holds the message opens its options (D-12)", () => {
	it("at 500 ms and not at 499", () => {
		setup();
		fireEvent.pointerDown(text(), touch);
		wait(HOLD_MS - 1);
		expect(menu()).toBeNull();
		wait(1);
		expect(menu()).not.toBeNull();
	});

	it("a tap does not open it", () => {
		setup();
		fireEvent.pointerDown(text(), touch);
		wait(HOLD_MS - 1);
		release(text());
		wait(HOLD_MS);
		expect(menu()).toBeNull();
	});

	it("releasing the finger neither closes it nor chooses", () => {
		setup();
		const message = text();
		fireEvent.pointerDown(message, touch);
		wait(HOLD_MS);
		release(message);
		wait(5000);
		expect(menu()).not.toBeNull();
	});

	it.each([
		["a drag of 11px is scrolling", HOLD_TOLERANCE_PX + 1, false],
		["a tremble of 10px still holds", HOLD_TOLERANCE_PX, true],
	])("%s", (_name, moved, opens) => {
		setup();
		fireEvent.pointerDown(text(), touch);
		fireEvent.pointerMove(text(), { ...touch, clientY: 50 + moved });
		wait(HOLD_MS);
		expect(menu() !== null).toBe(opens);
	});

	it("the browser taking the finger does not open it", () => {
		setup();
		fireEvent.pointerDown(text(), touch);
		fireEvent.pointerCancel(text(), touch);
		wait(HOLD_MS);
		expect(menu()).toBeNull();
	});

	it("a mouse never opens it and keeps its right click", () => {
		setup();
		const message = text();
		fireEvent.pointerDown(message, { ...touch, pointerType: "mouse" });
		wait(HOLD_MS);
		expect(menu()).toBeNull();
		expect(menuRefused(message)).toBe(false);
	});

	it("the browser's long press menu is refused where ours opens", () => {
		setup();
		const message = text();
		fireEvent.pointerDown(message, touch);
		expect(menuRefused(message)).toBe(true);
	});

	it("a message without options opens nothing and keeps the browser's menu", () => {
		setup();
		const message = screen.getByText(OLD);
		fireEvent.pointerDown(message, touch);
		wait(HOLD_MS);
		expect(menu()).toBeNull();
		expect(menuRefused(message)).toBe(false);
	});

	it("a hold that begins on the quote opens the menu and does not jump", () => {
		const { jump } = setup();
		const target = quote();
		fireEvent.pointerDown(target, touch);
		wait(HOLD_MS);
		expect(menu()).not.toBeNull();
		release(target);
		expect(jump).not.toHaveBeenCalled();
	});

	it("a short touch on the quote is still its click", () => {
		const { jump } = setup();
		fireEvent.pointerDown(quote(), touch);
		wait(HOLD_MS - 1);
		release(quote());
		expect(jump).toHaveBeenCalledOnce();
		expect(menu()).toBeNull();
	});

	it("after a hold, the keyboard still presses the quote", () => {
		const { jump } = setup();
		const target = quote();
		fireEvent.pointerDown(target, touch);
		wait(HOLD_MS);
		fireEvent.keyDown(target, { key: "Enter" });
		fireEvent.click(target);
		expect(jump).toHaveBeenCalledOnce();
	});
});
