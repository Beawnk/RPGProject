import { act, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HOLD_MS, HOLD_TOLERANCE_PX, MESSAGE_ACTION } from "./messageAction";
import { MessageArticle } from "./MessageArticle";

const ANA = "Da Ana";
const BIA = "Da Bia";
const EDIT = "Editar";
const touch = { pointerType: "touch", clientX: 50, clientY: 50 };
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

/** Ana's message has an action; Bia's has none. */
function setup() {
	render(
		<>
			<MessageArticle className="flex">
				<p>{ANA}</p>
				<button {...MESSAGE_ACTION}>{EDIT}</button>
			</MessageArticle>
			<MessageArticle>
				<p>{BIA}</p>
			</MessageArticle>
		</>,
	);
}
const text = () => screen.getByText(ANA);
const other = () => screen.getByText(BIA);
const isHeld = (inside: HTMLElement) => inside.closest("article")!.hasAttribute("data-held");
function hold(target: HTMLElement) {
	fireEvent.pointerDown(target, touch);
	wait(HOLD_MS);
	fireEvent.pointerUp(target, touch);
}
/** Whether the browser's own long press menu was refused. */
function menuRefused(target: HTMLElement) {
	const event = createEvent.contextMenu(target);
	fireEvent(target, event);
	return event.defaultPrevented;
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("MessageArticle: a finger holds the message to see its actions", () => {
	it("only after the whole time, and it stays once the finger leaves", () => {
		setup();
		fireEvent.pointerDown(text(), touch);
		wait(HOLD_MS - 1);
		expect(isHeld(text())).toBe(false);
		wait(1);
		expect(isHeld(text())).toBe(true);
		fireEvent.pointerUp(text(), touch);
		wait(5000);
		expect(isHeld(text())).toBe(true);
	});

	it("a tap does not hold", () => {
		setup();
		fireEvent.pointerDown(text(), touch);
		wait(HOLD_MS - 1);
		fireEvent.pointerUp(text(), touch);
		wait(HOLD_MS);
		expect(isHeld(text())).toBe(false);
	});

	it("scrolling does not hold: neither the drag nor the browser taking the finger", () => {
		setup();
		fireEvent.pointerDown(text(), touch);
		fireEvent.pointerMove(text(), { ...touch, clientY: 50 + HOLD_TOLERANCE_PX + 1 });
		wait(HOLD_MS);
		expect(isHeld(text())).toBe(false);
		fireEvent.pointerDown(text(), touch);
		fireEvent.pointerCancel(text(), touch);
		wait(HOLD_MS);
		expect(isHeld(text())).toBe(false);
	});

	it("a finger that only trembles still holds", () => {
		setup();
		fireEvent.pointerDown(text(), touch);
		fireEvent.pointerMove(text(), { ...touch, clientX: 50 + HOLD_TOLERANCE_PX });
		wait(HOLD_MS);
		expect(isHeld(text())).toBe(true);
	});

	it("pressing the action keeps it, pressing anywhere else hides it", () => {
		setup();
		hold(text());
		fireEvent.pointerDown(screen.getByRole("button"), touch);
		expect(isHeld(text())).toBe(true);
		fireEvent.pointerDown(other(), touch);
		expect(isHeld(text())).toBe(false);
	});

	it("a mouse never holds and keeps its right click", () => {
		setup();
		fireEvent.pointerDown(text(), { ...touch, pointerType: "mouse" });
		wait(HOLD_MS);
		expect(isHeld(text())).toBe(false);
		expect(menuRefused(text())).toBe(false);
	});

	it("the browser's long press is refused only where there is an action", () => {
		setup();
		hold(text());
		expect(menuRefused(text())).toBe(true);
		hold(other());
		expect(isHeld(other())).toBe(false);
		expect(menuRefused(other())).toBe(false);
	});
});
