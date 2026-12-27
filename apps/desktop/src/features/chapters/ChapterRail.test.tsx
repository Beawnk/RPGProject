import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { TooltipProvider } from "@/components/ui/tooltip";
import { makeStore } from "@/store/store";
import { snapshotLoaded } from "@/store/tableSlice";
import { makeChapter, makeChapterList, makeSnapshot } from "@/test/fixtures";
import { ChapterRail } from "./ChapterRail";

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const chapters = [
	makeChapter({ number: 1, title: "O porão", closedAt: 2 }),
	makeChapter({ number: 2, openedAt: 3 }),
];

/** Stand-ins for what sits beside the rail on the table screen. */
const COMPOSER = "compositor";
const SEND = "Enviar";
const onSend = vi.fn();
const onShowChapter = vi.fn();
const onOpenNext = vi.fn();

function setup({ dialog = false } = {}) {
	const store = makeStore();
	store.dispatch(snapshotLoaded(makeSnapshot({ chapters: makeChapterList(chapters, 3) })));
	const view = render(
		<Provider store={store}>
			<TooltipProvider>
				<ChapterRail
					tableId={TABLE_ID}
					buttonRef={createRef()}
					onShowChapter={onShowChapter}
					onOpenNext={onOpenNext}
				/>
				<div data-testid="feed" />
				<textarea aria-label={COMPOSER} />
				<button onClick={onSend}>{SEND}</button>
				<Dialog open={dialog}>
					<DialogContent aria-describedby={undefined}>
						<DialogTitle>{SEND}</DialogTitle>
					</DialogContent>
				</Dialog>
			</TooltipProvider>
		</Provider>,
	);
	return { ...view, user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }) };
}

const button = () => screen.getByRole("button", { name: /^Sessões/ });
/** The 56px strip: the button and the empty area below it. */
const rail = () => button().parentElement!;
const list = () => screen.queryByRole("navigation", { name: "Sessões da mesa" });
const isOpen = () => button().getAttribute("aria-expanded") === "true";
const composer = () => screen.getByRole("textbox", { name: COMPOSER });
const send = () => screen.getByRole("button", { name: SEND });
const readRow = () => screen.getByTitle("Sessão 2");
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

/** The transparent layer an open list puts over everything but itself and the rail. */
const layer = () => screen.queryByTestId("chapters-layer");
/** jsdom has no hit testing: while the layer is there, it is what a real click would reach. */
const reached = (target: HTMLElement) => layer() ?? target;

beforeEach(() => {
	onSend.mockReset();
	onShowChapter.mockReset();
	onOpenNext.mockReset();
	vi.useFakeTimers();
	// Testing Library waits on a timer after each user event, and moves it by itself only under a
	// global `jest`; without this every event would hang on the fake clock.
	vi.stubGlobal("jest", { advanceTimersByTime: vi.advanceTimersByTime });
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

describe('ChapterRail: the "Sessões" tip never outlives the mouse', () => {
	const tip = () => screen.queryByRole("tooltip");

	it("does not come back when the list that hid it closes behind the mouse", async () => {
		const { user } = setup();
		await user.hover(button());
		// The tip opens on a timer of 0 ms and is drawn a moment later.
		await act(async () => void vi.advanceTimersByTime(1));
		expect(tip()).toBeInTheDocument();
		wait(300);
		expect(isOpen()).toBe(true);
		expect(tip()).toBeNull();
		await user.hover(composer());
		wait(500);
		expect(isOpen()).toBe(false);
		expect(tip()).toBeNull();
	});

	it("does not come with the focus that a click outside gives back to the button", async () => {
		const { user } = setup();
		// jsdom matches :focus-visible on any focus; a browser does not after a click.
		const target = button();
		const matches = target.matches.bind(target);
		target.matches = ((selector: string) =>
			selector !== ":focus-visible" && matches(selector)) as typeof target.matches;
		await user.click(button());
		expect(isOpen()).toBe(true);
		await user.click(layer()!);
		await act(async () => void vi.advanceTimersByTime(1));
		expect(isOpen()).toBe(false);
		expect(button()).toHaveFocus();
		expect(tip()).toBeNull();
	});

	it("shows when the keyboard reaches the button", async () => {
		const { user } = setup();
		await user.tab();
		await act(async () => void vi.advanceTimersByTime(1));
		expect(button()).toHaveFocus();
		expect(tip()).toHaveTextContent("Sessões");
	});
});

describe("ChapterRail: a mouse that stops on the rail opens the list (Phase 2 D-13)", () => {
	it("a mouse that only crosses it (under 300 ms) does not open", async () => {
		const { user } = setup();
		await user.hover(rail());
		wait(299);
		await user.hover(composer());
		wait(2000);
		expect(isOpen()).toBe(false);
	});

	it("300 ms still opens, without taking the focus from the composer", async () => {
		const { user } = setup();
		await user.click(composer());
		await user.hover(rail());
		wait(299);
		expect(isOpen()).toBe(false);
		wait(1);
		expect(isOpen()).toBe(true);
		expect(list()).toBeInTheDocument();
		await user.keyboard("A porta range.");
		expect(composer()).toHaveFocus();
		expect(composer()).toHaveValue("A porta range.");
	});

	it("leaving for under 500 ms and coming back, to the rail or to the list, does not close", async () => {
		const { user } = setup();
		await user.hover(rail());
		wait(300);
		await user.hover(reached(composer()));
		wait(499);
		await user.hover(rail());
		wait(2000);
		expect(isOpen()).toBe(true);
		await user.hover(reached(composer()));
		wait(499);
		await user.hover(readRow());
		wait(2000);
		expect(isOpen()).toBe(true);
	});

	it("moving the mouse back to the composer closes it after 500 ms, with the focus still there", async () => {
		const { user } = setup();
		await user.click(composer());
		await user.hover(rail());
		wait(300);
		await user.hover(reached(composer()));
		wait(499);
		expect(isOpen()).toBe(true);
		wait(1);
		expect(isOpen()).toBe(false);
		expect(composer()).toHaveFocus();
	});

	it("the button answers at once, without any transition", () => {
		setup();
		expect(rail()).toHaveClass("group/rail");
		expect(button()).toHaveClass(
			"group-hover/rail:before:bg-frame",
			"hover:before:bg-frame",
			"transition-none",
		);
		expect(button()).not.toHaveClass("before:bg-frame");
	});

	it("keeps the button in the frame color while the list is open", async () => {
		const { user } = setup();
		await user.click(button());
		expect(button()).toHaveClass("before:bg-frame");
	});

	it("leaving the screen clears a timer that is still running", async () => {
		const { user, unmount } = setup();
		await user.hover(rail());
		const running = vi.getTimerCount();
		expect(running).toBeGreaterThan(0);
		unmount();
		expect(vi.getTimerCount()).toBeLessThan(running);
		wait(2000);
	});
});

describe("ChapterRail: click, touch and keyboard open at once", () => {
	it("a click opens at once and focuses the row being read", async () => {
		const { user } = setup();
		await user.click(button());
		expect(isOpen()).toBe(true);
		expect(readRow()).toHaveFocus();
	});

	it("a touch opens at once", async () => {
		const { user } = setup();
		await user.pointer({ keys: "[TouchA]", target: button() });
		expect(isOpen()).toBe(true);
	});

	it.each([
		["Enter", "{Enter}"],
		["Space", " "],
	])("%s opens and focuses the row being read", async (_, key) => {
		const { user } = setup();
		act(() => button().focus());
		await user.keyboard(key);
		expect(isOpen()).toBe(true);
		expect(readRow()).toHaveFocus();
	});

	it.each(["click", "touch", "keyboard"])(
		"opened by %s, it does not close because the mouse left",
		async (how) => {
			const { user } = setup();
			if (how === "click") await user.click(button());
			else if (how === "touch") await user.pointer({ keys: "[TouchA]", target: button() });
			else {
				act(() => button().focus());
				await user.keyboard("{Enter}");
			}
			await user.hover(readRow());
			await user.hover(reached(composer()));
			wait(5000);
			expect(isOpen()).toBe(true);
		},
	);

	it.each(["touch", "pen"])("a %s over the rail never starts the hover timer", (pointerType) => {
		setup();
		fireEvent.pointerEnter(rail(), { pointerType });
		wait(2000);
		expect(isOpen()).toBe(false);
	});

	it("a click on the button of a list the mouse opened keeps it open, now for good", async () => {
		const { user } = setup();
		await user.hover(button());
		wait(300);
		await user.click(button());
		expect(isOpen()).toBe(true);
		expect(readRow()).toHaveFocus();
		await user.hover(reached(composer()));
		wait(5000);
		expect(isOpen()).toBe(true);
	});

	it("a second click on the button closes it", async () => {
		const { user } = setup();
		await user.click(button());
		await user.click(button());
		expect(isOpen()).toBe(false);
		wait(5000);
		expect(isOpen()).toBe(false);
	});
});

describe("ChapterRail: closing", () => {
	it("Esc closes and returns the focus to the button", async () => {
		const { user } = setup();
		await user.click(button());
		await user.keyboard("{Escape}");
		expect(isOpen()).toBe(false);
		expect(button()).toHaveFocus();
	});

	it("Esc on a list the mouse opened leaves the focus where it was", async () => {
		const { user } = setup();
		await user.click(composer());
		await user.hover(rail());
		wait(300);
		await user.keyboard("{Escape}");
		expect(isOpen()).toBe(false);
		expect(composer()).toHaveFocus();
	});

	it("with the list open by hover, a click on the composer only closes it; a second one acts", async () => {
		const { user } = setup();
		await user.hover(rail());
		wait(300);
		await user.click(reached(composer()));
		expect(isOpen()).toBe(false);
		expect(composer()).not.toHaveFocus();
		await user.click(reached(composer()));
		expect(composer()).toHaveFocus();
	});

	it("with the list open by hover, a click on 'Enviar' only closes it; a second one sends", async () => {
		const { user } = setup();
		await user.click(composer());
		await user.hover(rail());
		wait(300);
		await user.click(reached(send()));
		expect(isOpen()).toBe(false);
		expect(onSend).not.toHaveBeenCalled();
		// The focus stays where it was: that click belongs to nobody.
		expect(composer()).toHaveFocus();
		await user.click(reached(send()));
		expect(onSend).toHaveBeenCalledTimes(1);
	});

	it.each([
		["main", 0],
		["right", 2],
	])(
		"a press of the %s button does not close it: only the click the layer took",
		async (_, which) => {
			const { user } = setup();
			await user.hover(rail());
			wait(300);
			// Radix starts listening to presses outside a moment after the opening.
			wait(1);
			fireEvent.pointerDown(layer()!, { pointerType: "mouse", button: which });
			expect(layer()).toBeInTheDocument();
			fireEvent.click(layer()!);
			expect(isOpen()).toBe(false);
		},
	);

	it("a click outside a list opened by click gives the focus back to the button", async () => {
		const { user } = setup();
		await user.click(button());
		await user.click(reached(send()));
		expect(isOpen()).toBe(false);
		expect(onSend).not.toHaveBeenCalled();
		expect(button()).toHaveFocus();
	});

	it("choosing a session closes the list, whatever the mouse does next", async () => {
		const { user } = setup();
		await user.hover(rail());
		wait(300);
		await user.click(screen.getByTitle("Sessão 1: O porão"));
		expect(isOpen()).toBe(false);
		expect(onShowChapter).toHaveBeenCalledExactlyOnceWith(1);
		wait(2000);
		expect(isOpen()).toBe(false);
	});
});

describe("ChapterRail: dialogs opened from the list", () => {
	it("the pencil closes the list and opens D5; closing it returns the focus to the button", async () => {
		const { user } = setup();
		await user.hover(rail());
		wait(300);
		await user.click(screen.getByRole("button", { name: "Trocar título da Sessão 1" }));
		// The dialog hides the rest of the page from roles, so the list is looked up by its tag.
		expect(document.querySelector("nav")).toBeNull();
		expect(screen.getByRole("textbox", { name: "Título" })).toHaveValue("O porão");
		await user.click(screen.getByRole("button", { name: "Manter título" }));
		wait(1);
		expect(screen.queryByRole("dialog")).toBeNull();
		expect(button()).toHaveFocus();
	});

	it("'Abrir Sessão 3' closes the list and asks for D4", async () => {
		const { user } = setup();
		await user.click(button());
		await user.click(screen.getByRole("button", { name: "Abrir Sessão 3" }));
		expect(isOpen()).toBe(false);
		expect(onOpenNext).toHaveBeenCalledTimes(1);
	});
});

describe("ChapterRail: over the screen, never pushing it", () => {
	it("the layer covers everything, right below the list, and is nobody's stop", async () => {
		const { user } = setup();
		expect(layer()).toBeNull();
		await user.hover(rail());
		wait(300);
		expect(layer()).toHaveClass("fixed", "inset-0", "z-[29]");
		expect(layer()).toHaveAttribute("aria-hidden", "true");
		expect(layer()).not.toHaveAttribute("tabindex");
		// The rail comes above it, so its button still answers.
		expect(rail()).toHaveClass("z-30");
	});

	it("the open list changes neither the scroll nor the place of the feed, and stays below dialogs", async () => {
		const { user, unmount } = setup();
		const feed = screen.getByTestId("feed");
		feed.scrollTop = 120;
		const before = feed.previousElementSibling;
		await user.hover(rail());
		wait(300);
		expect(feed.scrollTop).toBe(120);
		// Out of the flow (jsdom has no widths: the real ones were measured in the browser).
		expect(list()!.closest("[data-radix-popper-content-wrapper]")).toHaveStyle({
			position: "fixed",
		});
		expect(feed.previousElementSibling).toBe(before);
		expect(list()!.closest("[data-state=open]")).toHaveClass("z-30");
		unmount();

		setup({ dialog: true });
		expect(screen.getByRole("dialog")).toHaveClass("z-50");
	});
});
