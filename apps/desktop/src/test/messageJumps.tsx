import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { Channel, FeedPage, TableEvent } from "@rpg/core";
import type { ReactNode } from "react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { makeStore } from "@/store/store";
import { eventsReceived, snapshotLoaded } from "@/store/tableSlice";
import {
	makeChapter,
	makeChapterList,
	makeEvent,
	makePage,
	makeSeat,
	makeSeatList,
	makeSnapshot,
	type EventInput,
} from "./fixtures";
import { fakeListLayout, ROW, VIEWPORT } from "./listLayout";

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const BACK = "Voltar para a resposta";
const HIGHLIGHT = "[&>article]:bg-accent";
const seats = [makeSeat(), makeSeat({ id: "p1", role: "player", displayName: "Ana", joinedAt: 2 })];

/**
 * FEED-11, Phase 2.1 UI-SPEC "Pulo até a original": the same tests for the story and for the
 * Conversa, where Ana reads what the GM wrote. `children` is the list, with whoever keeps its way
 * back.
 */
export function describeMessageJumps({
	channel,
	children,
}: {
	channel: Channel;
	children: ReactNode;
}): void {
	const T0 = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
	const said = (seq: number, answers?: TableEvent, overrides: EventInput = {}): TableEvent =>
		makeEvent({
			seq,
			type: channel === "story" ? "speech" : "ooc",
			body: `texto ${seq}`,
			createdAt: T0 + seq * 1000,
			answers,
			...overrides,
		});
	/** The messages `from` to `to`; `quotes` says which of them answer which. */
	const talk = (from: number, to: number, quotes: Record<number, number> = {}) =>
		Array.from({ length: to - from + 1 }, (_, i) => {
			const quoted = quotes[from + i];
			return said(from + i, quoted === undefined ? undefined : said(quoted));
		});

	function open(events: TableEvent[], page: Partial<FeedPage> = { hasMoreBefore: true }) {
		const store = makeStore();
		const window = makePage(events, page);
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					table: { id: TABLE_ID, name: "A Sala Escura", createdAt: T0 },
					mySeatId: "p1",
					seats: makeSeatList(seats),
					chapters: makeChapterList([makeChapter({ openedAt: T0 })]),
					headSeq: events.at(-1)!.seq,
					story: { chapterNumber: 1, page: channel === "story" ? window : makePage() },
					conversation: channel === "story" ? makePage() : window,
				}),
			),
		);
		render(
			<Provider store={store}>
				<TooltipProvider>{children}</TooltipProvider>
			</Provider>,
		);
		return store;
	}

	const log = () => screen.getByRole("log");
	const row = (seq: number) => log().querySelector<HTMLElement>(`[data-feed-row="event-${seq}"]`)!;
	const offsetOf = (seq: number) => row(seq).getBoundingClientRect().top;
	const quoteIn = (seq: number) => within(row(seq)).getByRole("button", { name: /^Em resposta a/ });
	const button = (name: string) => screen.queryByRole("button", { name });
	const scrollTo = (top: number) => {
		log().scrollTop = top;
		fireEvent.scroll(log());
	};
	/** Puts a message at the top of the list, as a reader who scrolls. */
	const read = (seq: number) => scrollTo(log().scrollTop + offsetOf(seq));
	/** Clicks; the scroll event of a list that code moved comes later, like in a browser. */
	const click = (element: HTMLElement) => {
		fireEvent.click(element);
		fireEvent.scroll(log());
	};
	const expectReached = (seq: number) => {
		expect(offsetOf(seq)).toBe(0);
		expect(row(seq)).toHaveFocus();
		expect(row(seq)).toHaveClass(HIGHLIGHT);
	};

	describe(`the jump to the original and back, in the ${channel} (FEED-11)`, () => {
		let layout: ReturnType<typeof fakeListLayout>;
		beforeEach(() => {
			vi.useFakeTimers();
			layout = fakeListLayout();
		});
		afterEach(() => {
			layout.restore();
			vi.useRealTimers();
		});

		describe("with the original loaded", () => {
			it("a click puts it at the top, with the focus and the highlight, which ends after 2 s", () => {
				open(talk(101, 150, { 140: 120 }));
				read(140);
				click(quoteIn(140));
				expectReached(120);
				act(() => vi.advanceTimersByTime(1999));
				expect(row(120)).toHaveClass(HIGHLIGHT);
				act(() => vi.advanceTimersByTime(1));
				expect(row(120)).not.toHaveClass(HIGHLIGHT);
				expect(row(120)).toHaveClass("[&>article]:motion-safe:transition-colors");
				expect(row(120)).toHaveFocus();
				expect(layout.scrollToCalls).toEqual([]);
			});

			it("'Voltar para a resposta' does the same for the answer, and goes away", () => {
				open(talk(101, 150, { 140: 120 }));
				read(140);
				expect(button(BACK)).toBeNull();
				click(quoteIn(140));
				expect(button(BACK)).toHaveAttribute("data-variant", "secondary");
				act(() => vi.advanceTimersByTime(5000));
				click(button(BACK)!);
				expectReached(140);
				expect(row(120)).not.toHaveAttribute("tabindex");
				expect(button(BACK)).toBeNull();
				act(() => vi.advanceTimersByTime(2000));
				expect(row(140)).not.toHaveClass(HIGHLIGHT);
			});

			it("the same quote twice lights the original again, for another 2 s", () => {
				open(talk(101, 150, { 140: 120 }));
				read(140);
				click(quoteIn(140));
				act(() => vi.advanceTimersByTime(1500));
				click(quoteIn(140));
				act(() => vi.advanceTimersByTime(1500));
				expect(row(120)).toHaveClass(HIGHLIGHT);
				act(() => vi.advanceTimersByTime(500));
				expect(row(120)).not.toHaveClass(HIGHLIGHT);
			});

			it("two quotes in a row keep only the last answer to go back to", () => {
				open(talk(101, 150, { 140: 120, 120: 105 }));
				read(140);
				click(quoteIn(140));
				click(quoteIn(120));
				expectReached(105);
				click(button(BACK)!);
				expectReached(120);
				expect(button(BACK)).toBeNull();
			});

			it("with the answer still in sight there is nothing to go back to", () => {
				open(talk(101, 150, { 140: 137 }));
				read(138);
				click(quoteIn(140));
				expectReached(137);
				expect(offsetOf(140)).toBeLessThan(VIEWPORT);
				expect(button(BACK)).toBeNull();
			});

			it("the button goes away when the answer shows on the screen again", () => {
				open(talk(101, 150, { 140: 120 }));
				read(140);
				click(quoteIn(140));
				read(136);
				expect(offsetOf(140)).toBe(VIEWPORT);
				expect(button(BACK)).toBeInTheDocument();
				scrollTo(log().scrollTop + 1);
				expect(button(BACK)).toBeNull();
			});

			it("stops a glide to the end that was on its way", () => {
				open(talk(101, 150, { 120: 105 }));
				read(120);
				click(button("Ir para o fim")!);
				expect(layout.scrollToCalls).toHaveLength(1);
				click(quoteIn(120));
				expectReached(105);
				// Positions count as the reader's again at once: this is not a frame of the glide.
				read(119);
				expect(button(BACK)).toBeNull();
				expect(button("Ir para o fim")).toBeInTheDocument();
			});

			it("a page that enters above later keeps the original in its place", () => {
				const store = open(talk(101, 150, { 140: 120 }));
				read(140);
				click(quoteIn(140));
				const events = [said(151)];
				act(() => void store.dispatch(eventsReceived({ tableId: TABLE_ID, events })));
				expect(offsetOf(120)).toBe(0);
				expect(log().scrollTop).toBe(20 * ROW);
			});
		});
	});
}
