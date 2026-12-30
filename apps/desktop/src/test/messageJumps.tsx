import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { Channel, FeedPage, TableEvent } from "@rpg/core";
import type { ReactNode } from "react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiError } from "@/services/api";
import { makeStore } from "@/store/store";
import {
	chaptersUpdated,
	eventsReceived,
	feedReloadStarted,
	showChapter,
	snapshotLoaded,
} from "@/store/tableSlice";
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
import { fakeListLayout, VIEWPORT } from "./listLayout";

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const BACK = "Voltar para a resposta";
const HIGHLIGHT = "[&>article]:bg-accent";
const seats = [makeSeat(), makeSeat({ id: "p1", role: "player", displayName: "Ana", joinedAt: 2 })];

/**
 * FEED-11, Phase 2.1 UI-SPEC "Pulo até a original": the same tests for the story and for the
 * Conversa, where Ana reads what the GM wrote. `children` is the list, with whoever keeps its way
 * back. `ask` is the request for a page of it: the file that calls this replaces it with a mock.
 */
export function describeMessageJumps({
	channel,
	ask,
	children,
}: {
	channel: Channel;
	// Each list has a request of its own, with its own arguments.
	ask: Mock<(...args: never[]) => Promise<FeedPage>>;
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
	/** UI-SPEC "Botão flutuante da lista": never two at once. */
	const expectOneFloatingButton = () => {
		const names = /^(Voltar para a resposta|Novas mensagens|Ir para o fim|Indo para o fim…)$/;
		expect(screen.queryAllByRole("button", { name: names }).length).toBeLessThanOrEqual(1);
	};
	const scrollTo = (top: number) => {
		log().scrollTop = top;
		fireEvent.scroll(log());
		expectOneFloatingButton();
	};
	/** Puts a message at the top of the list, as a reader who scrolls. */
	const read = (seq: number) => scrollTo(log().scrollTop + offsetOf(seq));
	/** Clicks; the scroll event of a list that code moved comes later, like in a browser. */
	const click = (element: HTMLElement) => {
		fireEvent.click(element);
		expectOneFloatingButton();
		fireEvent.scroll(log());
		expectOneFloatingButton();
	};
	const SEARCHING = "Procurando a mensagem…";
	const FAILED = "Não foi possível abrir a mensagem original.";
	const RETRY = "Tentar novamente";
	const dots = () => log().querySelectorAll('[data-slot="loading-dots"]');
	/** The requests made, by the message before which each one asked. */
	const askedBefore = () =>
		(ask.mock.calls as unknown[][]).map((args) =>
			channel === "story" ? (args[2] as { before: number }).before : args[1],
		);
	/** Page requests the test answers by hand, in the order they were made. */
	let pages: { resolve: (page: FeedPage) => void; reject: (error: unknown) => void }[] = [];
	const answer = async (page: FeedPage) => {
		await act(async () => pages.at(-1)!.resolve(page));
		expectOneFloatingButton();
		fireEvent.scroll(log());
	};
	const middle = (from: number, to: number) =>
		makePage(talk(from, to), { hasMoreBefore: true, hasMoreAfter: true });
	const fail = (code: ApiError["code"] = "network") =>
		act(async () => pages.at(-1)!.reject(new ApiError(code)));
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
			pages = [];
			ask.mockReset();
			ask.mockImplementation(
				() => new Promise((resolve, reject) => pages.push({ resolve, reject })),
			);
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

			it("a new message does not take its place; when it goes, 'Novas mensagens' shows (backstop)", () => {
				const store = open(talk(101, 150, { 130: 110 }));
				read(130);
				expect(button("Ir para o fim")).toBeInTheDocument();
				click(quoteIn(130));
				const before = button(BACK);
				const events = [said(151)];
				act(() => void store.dispatch(eventsReceived({ tableId: TABLE_ID, events })));
				expectOneFloatingButton();
				expect(offsetOf(110)).toBe(0);
				expect(button(BACK)).toBe(before);
				click(button(BACK)!);
				expectReached(130);
				expect(button("Novas mensagens")).toHaveAttribute("data-variant", "default");
			});

			it("a new message does not move who jumped from the very end", () => {
				const store = open(talk(101, 150, { 150: 120 }));
				// No scroll event yet: the jump itself says that the reader left the end.
				fireEvent.click(quoteIn(150));
				const events = [said(151)];
				act(() => void store.dispatch(eventsReceived({ tableId: TABLE_ID, events })));
				expect(offsetOf(120)).toBe(0);
				expect(button(BACK)).toBeInTheDocument();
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

			it("a new message, and a page that was already on its way, leave the original in its place", async () => {
				const store = open(talk(101, 150, { 140: 120 }));
				scrollTo(150);
				expect(askedBefore()).toEqual([101]);
				// No scroll event yet: only the jump itself says which line is being read now.
				fireEvent.click(quoteIn(140));
				await act(async () => pages.at(-1)!.resolve(middle(51, 100)));
				expect(offsetOf(120)).toBe(0);
				const events = [said(151)];
				act(() => void store.dispatch(eventsReceived({ tableId: TABLE_ID, events })));
				expect(offsetOf(120)).toBe(0);
				expect(button(BACK)).toBeInTheDocument();
			});
		});

		describe("with the original in a page before the window", () => {
			/** 201 to 250; 240 answers 110, which is two pages away, and 239 answers 160, one away. */
			const openFar = () => {
				const store = open(talk(201, 250, { 240: 110, 239: 160 }));
				read(238);
				return store;
			};

			it("asks page by page without moving what is being read, and jumps when it comes", async () => {
				openFar();
				click(quoteIn(240));
				expect(within(row(240)).getByText(SEARCHING)).toHaveClass("sr-only");
				expect(quoteIn(240)).toHaveAttribute("aria-busy", "true");
				expect(quoteIn(240).querySelectorAll("svg")).toHaveLength(1);
				expect(dots()).toHaveLength(1);
				expect(quoteIn(240)).toContainElement(dots()[0] as SVGElement);
				expect(quoteIn(239)).not.toHaveAttribute("aria-busy");
				expect(askedBefore()).toEqual([201]);
				expect(offsetOf(238)).toBe(0);

				await answer(middle(151, 200));
				expect(offsetOf(238)).toBe(0);
				expect(askedBefore()).toEqual([201, 151]);
				expect(dots()).toHaveLength(1);
				expect(button(BACK)).toBeNull();

				await answer(middle(101, 150));
				expectReached(110);
				expect(dots()).toHaveLength(0);
				expect(screen.queryByText(SEARCHING)).toBeNull();
				expect(quoteIn(240)).not.toHaveAttribute("aria-busy");
				expect(ask).toHaveBeenCalledTimes(2);
				click(button(BACK)!);
				expectReached(240);
				expect(button(BACK)).toBeNull();
			});

			it("the reader's scroll cancels: what came stays, and there is no jump later", async () => {
				openFar();
				click(quoteIn(240));
				await answer(middle(151, 200));
				// The position put back by code is not the reader.
				fireEvent.scroll(log());
				expect(dots()).toHaveLength(1);
				scrollTo(log().scrollTop - 10);
				expect(dots()).toHaveLength(0);
				expect(screen.queryByText(SEARCHING)).toBeNull();
				const at = offsetOf(238);
				await answer(middle(101, 150));
				expect(offsetOf(238)).toBe(at);
				expect(row(110)).not.toHaveClass(HIGHLIGHT);
				expect(row(160)).toBeInTheDocument();
				expect(button(BACK)).toBeNull();
				expect(screen.queryByText(FAILED)).toBeNull();
				expect(ask).toHaveBeenCalledTimes(2);
			});

			it("one search at a time: another quote takes the place of the first", async () => {
				openFar();
				click(quoteIn(240));
				click(quoteIn(239));
				expect(dots()).toHaveLength(1);
				expect(quoteIn(239)).toContainElement(dots()[0] as SVGElement);
				expect(ask).toHaveBeenCalledTimes(1);
				await answer(middle(151, 200));
				expectReached(160);
				expect(dots()).toHaveLength(0);
				expect(ask).toHaveBeenCalledTimes(1);
				click(button(BACK)!);
				expectReached(239);
			});

			it.each(["network", "rate_limited"] as const)(
				"a page that fails (%s): one sentence, and 'Tentar novamente' goes on from there",
				async (code) => {
					openFar();
					click(quoteIn(240));
					await answer(middle(151, 200));
					await fail(code);
					expect(within(row(240)).getByRole("alert")).toHaveTextContent(
						/^Não foi possível abrir a mensagem original\.$/,
					);
					expect(screen.getAllByRole("alert")).toHaveLength(1);
					expect(dots()).toHaveLength(0);
					expect(offsetOf(238)).toBe(0);
					expect(button(BACK)).toBeNull();
					expect(ask).toHaveBeenCalledTimes(2);

					// A failure stays while the reader scrolls.
					scrollTo(log().scrollTop + 10);
					click(within(row(240)).getByRole("button", { name: RETRY }));
					expect(screen.queryByRole("alert")).toBeNull();
					expect(quoteIn(240)).toHaveFocus();
					expect(dots()).toHaveLength(1);
					expect(askedBefore()).toEqual([201, 151, 151]);
					await answer(middle(101, 150));
					expectReached(110);
				},
			);

			it("the beginning of the list without it: the very same sentence", async () => {
				openFar();
				click(quoteIn(240));
				await fail();
				// Without the Tab order, which moves to the row once its quote is focused (messageTurn).
				const block = () =>
					within(row(240))
						.getByRole("alert")
						.parentElement!.outerHTML.replace(/ tabindex="-?\d"/g, "");
				const told = block();
				click(within(row(240)).getByRole("button", { name: RETRY }));
				await answer(makePage(talk(151, 200), { hasMoreAfter: true }));
				expect(block()).toBe(told);
				expect(ask).toHaveBeenCalledTimes(2);
				// Nothing is left to ask for, so it says so again.
				click(within(row(240)).getByRole("button", { name: RETRY }));
				expect(within(row(240)).getByRole("alert")).toHaveTextContent(FAILED);
				expect(ask).toHaveBeenCalledTimes(2);
			});

			it("a page that had failed before is asked for again", async () => {
				openFar();
				scrollTo(0);
				await fail();
				expect(ask).toHaveBeenCalledTimes(1);
				read(238);
				click(quoteIn(239));
				expect(screen.queryByText(FAILED)).toBeNull();
				expect(askedBefore()).toEqual([201, 201]);
				await answer(middle(151, 200));
				expectReached(160);
			});

			it("a page already asked for by the reader's scroll is not asked for twice", async () => {
				openFar();
				scrollTo(100);
				expect(askedBefore()).toEqual([201]);
				read(238);
				click(quoteIn(239));
				expect(ask).toHaveBeenCalledTimes(1);
				expect(dots()).toHaveLength(1);
				await answer(middle(151, 200));
				expectReached(160);
				expect(ask).toHaveBeenCalledTimes(1);
			});

			it("the table loaded again ends the search, without an error and without a jump", async () => {
				const store = openFar();
				click(quoteIn(240));
				const window = makePage(talk(202, 251, { 240: 110 }), { hasMoreBefore: true });
				act(() => {
					store.dispatch(feedReloadStarted({ tableId: TABLE_ID }));
					store.dispatch(
						snapshotLoaded(
							makeSnapshot({
								mySeatId: "p1",
								seats: makeSeatList(seats, 2),
								chapters: makeChapterList([makeChapter({ openedAt: T0 })], 2),
								headSeq: 251,
								story: { chapterNumber: 1, page: channel === "story" ? window : makePage() },
								conversation: channel === "story" ? makePage() : window,
							}),
						),
					);
				});
				expect(dots()).toHaveLength(0);
				expect(screen.queryByRole("alert")).toBeNull();
				await answer(middle(151, 201));
				expect(log()).not.toHaveTextContent("texto 160");
				expect(ask).toHaveBeenCalledTimes(1);
				expect(button(BACK)).toBeNull();
			});

			it("'Ir para o fim' gives up on the search", async () => {
				openFar();
				click(quoteIn(240));
				click(button("Ir para o fim")!);
				expect(dots()).toHaveLength(0);
				await answer(middle(151, 200));
				expect(ask).toHaveBeenCalledTimes(1);
			});

			if (channel === "story") {
				it("another session on screen ends the search, without an error", async () => {
					const store = openFar();
					click(quoteIn(240));
					act(() => {
						store.dispatch(
							chaptersUpdated({
								tableId: TABLE_ID,
								chapters: makeChapterList(
									[
										makeChapter({ openedAt: T0, closedAt: T0 + 300_000 }),
										makeChapter({ number: 2, openedAt: T0 + 400_000 }),
									],
									2,
								),
							}),
						);
						const chosen = { tableId: TABLE_ID, number: 2 };
						store.dispatch(showChapter.pending("request", chosen));
						const other = makePage([said(260, undefined, { chapterNumber: 2 })], {
							hasMoreBefore: false,
						});
						store.dispatch(showChapter.fulfilled(other, "request", chosen));
					});
					expect(log()).toHaveTextContent("texto 260");
					expect(screen.queryByRole("alert")).toBeNull();
					expect(dots()).toHaveLength(0);
					await answer(middle(151, 200));
					expect(log()).not.toHaveTextContent("texto 160");
					expect(ask).toHaveBeenCalledTimes(1);
				});
			}
		});
	});
}
