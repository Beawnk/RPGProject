import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FeedPage, Seat, TableEvent } from "@rpg/core";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { platform } from "@/platform";
import { getChapterPage } from "@/services/api";
import { markWhispersSeen } from "@/services/prefs";
import { makeStore } from "@/store/store";
import {
	chaptersUpdated,
	eventsReceived,
	presenceChanged,
	showChapter,
	snapshotLoaded,
} from "@/store/tableSlice";
import { FeedList } from "./FeedList";
import { StoryTabs } from "./StoryTabs";
import {
	makeChapter,
	makeChapterList,
	makeEvent,
	makePage,
	makeSeat,
	makeSeatList,
	makeSnapshot,
} from "@/test/fixtures";
import { fakeListLayout, ROW } from "@/test/listLayout";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, getChapterPage: vi.fn() };
});

/** How many times a compact line was drawn (the line itself is the real one). */
const lines = vi.hoisted(() => ({ drawn: 0 }));
vi.mock("./WhisperLine", async (importOriginal) => {
	const { WhisperLine } = await importOriginal<typeof import("./WhisperLine")>();
	return {
		WhisperLine: (props: Parameters<typeof WhisperLine>[0]) => {
			lines.drawn += 1;
			return <WhisperLine {...props} />;
		},
	};
});

const getChapterPageMock = vi.mocked(getChapterPage);

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const seats: Seat[] = [
	makeSeat(),
	makeSeat({ id: "lucas", role: "player", displayName: "Lucas", joinedAt: 2 }),
	makeSeat({ id: "marina", role: "player", displayName: "Marina", joinedAt: 3 }),
	makeSeat({ id: "bia", role: "player", displayName: "Bia", joinedAt: 4 }),
];
const today = new Date();
const T0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();

const said = (seq: number, body = `narração ${seq}`) =>
	makeEvent({ seq, body, createdAt: T0 + seq * 1000 });
const whisper = (seq: number, seatId: string, to: string[], body = `segredo ${seq}`) =>
	makeEvent({
		seq,
		type: "speech",
		seatId,
		body,
		createdAt: T0 + seq * 1000,
		audience: { kind: "whisper", to },
	});

/** Lucas to Marina three times, Lucas to the GM, the GM to Bia. */
const session: TableEvent[] = [
	whisper(1, "lucas", ["marina"]),
	whisper(2, "lucas", ["marina"]),
	whisper(3, "marina", ["lucas"]),
	whisper(4, "lucas", ["gm"]),
	whisper(5, "gm", ["bia"]),
];

let layout: ReturnType<typeof fakeListLayout>;
let fetchSpy: MockInstance<typeof fetch>;

beforeEach(() => {
	layout = fakeListLayout();
	fetchSpy = vi.spyOn(globalThis, "fetch");
	getChapterPageMock.mockReset();
});

afterEach(() => {
	layout.restore();
	vi.restoreAllMocks();
	vi.useRealTimers();
});

function setup(
	events: TableEvent[] = session,
	{
		mySeatId = "gm",
		tableId = TABLE_ID,
		page,
	}: { mySeatId?: string; tableId?: string; page?: Partial<FeedPage> } = {},
) {
	const store = makeStore();
	store.dispatch(
		snapshotLoaded(
			makeSnapshot({
				table: { id: tableId, name: "A Sala Escura", createdAt: T0 },
				mySeatId,
				seats: makeSeatList(seats),
				chapters: makeChapterList([makeChapter({ openedAt: T0 })]),
				headSeq: events.at(-1)?.seq ?? 0,
				story: { chapterNumber: 1, page: makePage(events, page) },
			}),
		),
	);
	render(
		<Provider store={store}>
			<StoryTabs tableId={tableId}>
				{(feed) => <FeedList key={feed.view} onOpenChapter={vi.fn()} {...feed} />}
			</StoryTabs>
		</Provider>,
	);
	return store;
}

const log = () => screen.getByRole("log", { name: "Mensagens da mesa" });
const storyTab = () => screen.getByRole("tab", { name: /^História/ });
const whispersTab = () => screen.getByRole("tab", { name: /^Sussurros/ });
const viewButton = () => screen.getByRole("button", { name: "Ver sussurros de Lucas e Marina" });
/** The compact line, as one sentence. */
const line = () => viewButton().parentElement!;
/** The row of a message, the one "Ver" focuses. */
const rowOf = (body: string) => screen.getByText(body).closest("[data-feed-row]")!;
const receive = (store: ReturnType<typeof makeStore>, ...events: TableEvent[]) =>
	act(() => {
		store.dispatch(eventsReceived({ tableId: TABLE_ID, events }));
	});

describe("StoryTabs, the GM's 'História' (UI-SPEC Abas História | Sussurros)", () => {
	it("opens on 'História', with the start line in both tabs", async () => {
		setup();
		expect(storyTab()).toHaveAttribute("aria-selected", "true");
		expect(whispersTab()).toHaveAttribute("aria-selected", "false");
		expect(screen.getByText(/^Sessão 1 começou · /)).toBeInTheDocument();
		await userEvent.setup().click(whispersTab());
		expect(screen.getByText(/^Sessão 1 começou · /)).toBeInTheDocument();
	});

	it("shows one line for the whispers between players, without their text, and the GM's in place", () => {
		setup();
		expect(line()).toHaveTextContent("Lucas e Marina estão sussurrando (3) ·Ver");
		for (const hidden of ["segredo 1", "segredo 2", "segredo 3"]) {
			expect(screen.queryByText(hidden)).toBeNull();
			expect(document.body).not.toHaveTextContent(hidden);
		}
		expect(rowOf("segredo 4").querySelector("article")).toHaveClass("border-dashed");
		expect(screen.getByText("segredo 5")).toBeInTheDocument();
	});

	it("says no count for a single whisper", () => {
		setup([whisper(1, "lucas", ["marina"])]);
		expect(line()).toHaveTextContent("Lucas e Marina estão sussurrando ·Ver");
	});

	it("is not drawn again when nothing in it changed", () => {
		const store = setup();
		lines.drawn = 0;
		act(() => void store.dispatch(presenceChanged({ tableId: TABLE_ID, online: ["lucas"] })));
		expect(lines.drawn).toBe(0);
	});

	it("a whisper that joins the line counts, is news to whoever scrolled up, and keeps the focus on 'Ver'", () => {
		const store = setup([
			...Array.from({ length: 8 }, (_, i) => said(i + 1)),
			whisper(9, "lucas", ["marina"]),
		]);
		viewButton().focus();
		log().scrollTop = 0;
		fireEvent.scroll(log());
		receive(store, whisper(10, "marina", ["lucas"]));
		expect(line()).toHaveTextContent("estão sussurrando (2)");
		expect(screen.getByRole("button", { name: "Novas mensagens" })).toBeInTheDocument();
		expect(viewButton()).toHaveFocus();
		expect(document.body).not.toHaveTextContent("segredo 10");
	});
});

describe("StoryTabs, 'Sussurros' and 'Ver'", () => {
	it("shows the five whispers with their outline and 'Responder', and no narration", async () => {
		setup([said(0, "A porta range."), ...session]);
		await userEvent.setup().click(whispersTab());
		for (const seq of [1, 2, 3, 4, 5]) {
			expect(rowOf(`segredo ${seq}`).querySelector("article")).toHaveClass("border-dashed");
		}
		expect(screen.queryByText("A porta range.")).toBeNull();
		expect(screen.queryByRole("button", { name: /^Ver sussurros/ })).toBeNull();
		expect(screen.getAllByRole("button", { name: /^Responder/ })).toHaveLength(5);
		expect(screen.getByText("Hoje")).toBeInTheDocument();
	});

	it("'Ver' changes the tab, scrolls to the first whisper of the line, focuses and highlights it for 2 s", () => {
		vi.useFakeTimers();
		setup();
		fireEvent.click(viewButton());
		expect(whispersTab()).toHaveAttribute("aria-selected", "true");
		const row = rowOf("segredo 1");
		expect(row).toHaveFocus();
		expect(row).toHaveAttribute("tabindex", "-1");
		// The start line and "Hoje" are above it.
		expect(log().scrollTop).toBe(2 * ROW);
		expect(row).toHaveClass("[&>article]:bg-accent");
		act(() => vi.advanceTimersByTime(1999));
		expect(row).toHaveClass("[&>article]:bg-accent");
		act(() => vi.advanceTimersByTime(1));
		expect(row).not.toHaveClass("[&>article]:bg-accent");
		// The fade is motion, so it is off under prefers-reduced-motion.
		expect(row).toHaveClass("[&>article]:motion-safe:transition-colors");
		expect(row).toHaveFocus();
		expect(fetchSpy).not.toHaveBeenCalled();
	});

	it("jumps only once: coming back to the tab opens at the end, with nothing highlighted", async () => {
		setup();
		const user = userEvent.setup();
		await user.click(viewButton());
		await user.click(storyTab());
		await user.click(whispersTab());
		expect(rowOf("segredo 1")).not.toHaveAttribute("tabindex");
		expect(rowOf("segredo 1")).not.toHaveClass("[&>article]:bg-accent");
		// Start line, "Hoje" and five rows in a window of 400px.
		expect(log().scrollTop).toBe(7 * ROW - 400);
	});

	it("remembers the tab of the table while the app is open", async () => {
		const store = setup();
		await userEvent.setup().click(whispersTab());
		expect(store.getState().composer.storyTabByTable[TABLE_ID]).toBe("whispers");
	});
});

describe("StoryTabs, 'Sussurros' with nothing to show", () => {
	const EMPTY = "Nenhum sussurro nesta sessão.";
	/** Enough narration that "História" asks for nothing by itself. */
	const narrations = Array.from({ length: 8 }, (_, i) => said(101 + i));
	let pages: ((page: FeedPage) => void)[];

	beforeEach(() => {
		pages = [];
		getChapterPageMock.mockImplementation(() => new Promise((resolve) => pages.push(resolve)));
	});
	const answer = (page: FeedPage) => act(async () => pages.at(-1)!(page));

	it("says it at once when the window holds the whole session", async () => {
		setup(narrations);
		await userEvent.setup().click(whispersTab());
		expect(screen.getByText(EMPTY)).toBeInTheDocument();
		expect(getChapterPageMock).not.toHaveBeenCalled();
	});

	it("asks for the older pages one at a time and shows the whispers found there", async () => {
		setup(narrations, { page: { hasMoreBefore: true } });
		expect(getChapterPageMock).not.toHaveBeenCalled();
		await userEvent.setup().click(whispersTab());
		expect(screen.queryByText(EMPTY)).toBeNull();
		expect(screen.getByTestId("page-skeleton")).toBeInTheDocument();
		expect(getChapterPageMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 1, { before: 101 });

		// A page with no whisper: still nothing to say, and the one before it is asked for.
		await answer(makePage([said(51)], { hasMoreBefore: true, hasMoreAfter: true }));
		expect(screen.queryByText(EMPTY)).toBeNull();
		expect(getChapterPageMock).toHaveBeenLastCalledWith(TABLE_ID, 1, { before: 51 });

		await answer(makePage([whisper(2, "lucas", ["marina"])], { hasMoreAfter: true }));
		expect(screen.getByText("segredo 2")).toBeInTheDocument();
		expect(screen.queryByText(EMPTY)).toBeNull();
		expect(getChapterPageMock).toHaveBeenCalledTimes(2);
	});

	it("says it only after the last older page", async () => {
		setup(narrations, { page: { hasMoreBefore: true } });
		await userEvent.setup().click(whispersTab());
		await answer(makePage([said(51)], { hasMoreAfter: true }));
		expect(screen.getByText(EMPTY)).toBeInTheDocument();
	});

	it("keeps quiet while the session has newer messages to load", async () => {
		setup(narrations, { page: { hasMoreAfter: true } });
		await userEvent.setup().click(whispersTab());
		expect(screen.queryByText(EMPTY)).toBeNull();
		expect(getChapterPageMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 1, { after: 108 });
		await answer(makePage([said(109)], { hasMoreBefore: true }));
		expect(screen.getByText(EMPTY)).toBeInTheDocument();
	});
});

describe("StoryTabs, a jump across the GM's tabs (FEED-11, UI-SPEC Pulo até a original)", () => {
	const BACK = "Voltar para a resposta";
	const HIGHLIGHT = "[&>article]:bg-accent";
	const by = (event: TableEvent, answers: TableEvent) =>
		makeEvent({ ...event, body: `resposta ${event.seq}`, answers });
	const narrations = (from: number, count: number) =>
		Array.from({ length: count }, (_, i) => said(from + i));
	const secrets = (from: number, count: number) =>
		Array.from({ length: count }, (_, i) => whisper(from + i, "lucas", ["gm"]));
	const row = (seq: number) => log().querySelector<HTMLElement>(`[data-feed-row="event-${seq}"]`);
	const offsetOf = (seq: number) => row(seq)!.getBoundingClientRect().top;
	const back = () => screen.queryByRole("button", { name: BACK });
	/** Clicks; the scroll event of a list that code moved comes later, like in a browser. */
	const click = (element: Element) => {
		fireEvent.click(element);
		fireEvent.scroll(log());
		expect(
			screen.queryAllByRole("button", { name: /^(Voltar para a resposta|Novas|Ir para o fim)/ })
				.length,
		).toBeLessThanOrEqual(1);
	};
	const quoteIn = (seq: number) =>
		within(row(seq)!).getByRole("button", { name: /^Em resposta a/ });
	const expectReached = (seq: number) => {
		expect(offsetOf(seq)).toBe(0);
		expect(row(seq)).toHaveFocus();
		expect(row(seq)).toHaveClass(HIGHLIGHT);
	};
	const selected = () => screen.getByRole("tab", { selected: true }).textContent;
	/** Radix chooses a tab when the button goes down. */
	const choose = (tab: HTMLElement) => fireEvent.mouseDown(tab);

	/** 1 to 10 narrated, 11 to 20 whispered to the GM; Lucas answers the narration 2 in secret. */
	const aboutNarration = [
		...narrations(1, 10),
		...secrets(11, 10),
		by(whisper(21, "lucas", ["gm"]), said(2)),
		...secrets(22, 10),
	];

	it("from 'Sussurros', a quoted narration is reached in 'História', and the way back returns", () => {
		setup(aboutNarration);
		choose(whispersTab());
		expect(selected()).toMatch(/^Sussurros/);
		click(quoteIn(21));
		expect(selected()).toBe("História");
		expectReached(2);
		expect(back()).toBeInTheDocument();
		click(back()!);
		expect(selected()).toMatch(/^Sussurros/);
		expectReached(21);
		expect(back()).toBeNull();
		expect(getChapterPageMock).not.toHaveBeenCalled();
	});

	it("from 'História', my answer to a whisper between players goes to it in 'Sussurros', and back", () => {
		const between = whisper(3, "lucas", ["marina"]);
		const mine = by(whisper(20, "gm", ["lucas", "marina"]), between);
		setup([between, ...secrets(4, 8), ...narrations(12, 8), mine, ...narrations(21, 6)]);
		expect(row(3)).toBeNull();
		click(quoteIn(20));
		expect(selected()).toMatch(/^Sussurros/);
		expectReached(3);
		click(back()!);
		expect(selected()).toBe("História");
		expectReached(20);
		expect(back()).toBeNull();
	});

	it("an original that shows in both tabs is reached in the current one", () => {
		const events = [
			...secrets(1, 12),
			by(whisper(13, "gm", ["lucas"]), whisper(2, "lucas", ["gm"])),
			...secrets(14, 6),
		];
		setup(events);
		click(quoteIn(13));
		expect(selected()).toBe("História");
		expectReached(2);
		choose(whispersTab());
		click(quoteIn(13));
		expect(selected()).toMatch(/^Sussurros/);
		expectReached(2);
		click(back()!);
		expect(selected()).toMatch(/^Sussurros/);
		expectReached(13);
	});

	describe("with the original not loaded", () => {
		let pages: ((page: FeedPage) => void)[];
		beforeEach(() => {
			pages = [];
			getChapterPageMock.mockImplementation(() => new Promise((resolve) => pages.push(resolve)));
		});
		const answer = (page: FeedPage) => act(async () => pages.at(-1)!(page));
		const later = [
			...secrets(101, 10),
			by(whisper(111, "lucas", ["gm"]), said(20)),
			...secrets(112, 10),
		];
		const openWhispers = () => {
			setup(later, { page: { hasMoreBefore: true } });
			choose(whispersTab());
			click(quoteIn(111));
			expect(quoteIn(111)).toHaveAttribute("aria-busy", "true");
		};

		it("the pages load in the current tab, which changes only once it is found", async () => {
			openWhispers();
			await answer(makePage(secrets(51, 10), { hasMoreBefore: true, hasMoreAfter: true }));
			expect(selected()).toMatch(/^Sussurros/);
			expect(quoteIn(111)).toHaveAttribute("aria-busy", "true");
			await answer(makePage(narrations(10, 20), { hasMoreBefore: true, hasMoreAfter: true }));
			expect(selected()).toBe("História");
			expectReached(20);
			expect(getChapterPageMock).toHaveBeenCalledTimes(2);
			click(back()!);
			expect(selected()).toMatch(/^Sussurros/);
			expectReached(111);
		});

		it("whoever changes tab meanwhile gave up: the page that comes takes nobody anywhere", async () => {
			openWhispers();
			choose(storyTab());
			await answer(makePage(narrations(10, 20), { hasMoreBefore: true, hasMoreAfter: true }));
			expect(selected()).toBe("História");
			expect(row(20)).not.toHaveClass(HIGHLIGHT);
			expect(back()).toBeNull();
			expect(screen.queryByRole("alert")).toBeNull();
		});
	});

	it("changing tab by hand throws away the place to go back to", () => {
		setup(aboutNarration);
		choose(whispersTab());
		click(quoteIn(21));
		expect(back()).toBeInTheDocument();
		choose(whispersTab());
		expect(back()).toBeNull();
		choose(storyTab());
		expect(back()).toBeNull();
	});

	it("changing session throws it away too, also coming back to the same one", () => {
		const store = setup(aboutNarration);
		choose(whispersTab());
		click(quoteIn(21));
		expect(back()).toBeInTheDocument();
		const show = (number: number, events: TableEvent[]) =>
			act(() => {
				const chosen = { tableId: TABLE_ID, number };
				store.dispatch(showChapter.pending("request", chosen));
				store.dispatch(showChapter.fulfilled(makePage(events), "request", chosen));
			});
		act(() => {
			const chapters = [
				makeChapter({ openedAt: T0, closedAt: T0 + 50_000 }),
				makeChapter({ number: 2, openedAt: T0 + 60_000 }),
			];
			store.dispatch(chaptersUpdated({ tableId: TABLE_ID, chapters: makeChapterList(chapters) }));
		});
		show(2, [makeEvent({ seq: 60, body: "Outra sessão.", chapterNumber: 2, createdAt: T0 })]);
		expect(back()).toBeNull();
		show(1, aboutNarration);
		expect(back()).toBeNull();
	});

	describe("what a jump marks as seen", () => {
		const between = whisper(3, "lucas", ["marina"]);
		const unseen = () => whispersTab().getAttribute("aria-label");

		it("inside 'Sussurros': nothing but what the end of the list marks", () => {
			// Older whispers of the players, unseen because their page came after the end was seen.
			const events = [
				...Array.from({ length: 10 }, (_, i) => whisper(i + 1, "lucas", ["marina"])),
				by(whisper(11, "gm", ["lucas", "marina"]), between),
				...Array.from({ length: 6 }, (_, i) => whisper(i + 12, "lucas", ["marina"])),
			];
			setup(events);
			// "Ver" opens on the first whisper, away from the end: only that one counts as seen.
			fireEvent.click(screen.getAllByRole("button", { name: /^Ver sussurros/ })[0]!);
			expect(unseen()).toBe("Sussurros, 15 novos");
			click(quoteIn(11));
			expectReached(3);
			expect(unseen()).toBe("Sussurros, 15 novos");
			click(back()!);
			expectReached(11);
			expect(unseen()).toBe("Sussurros, 15 novos");
			log().scrollTop = 100 * ROW;
			fireEvent.scroll(log());
			expect(unseen()).toBeNull();
		});

		it("into 'Sussurros': the whisper reached, like 'Ver'; into 'História', none", () => {
			const more = Array.from({ length: 8 }, (_, i) => whisper(i + 4, "lucas", ["marina"]));
			const mine = by(whisper(30, "gm", ["lucas", "marina"]), between);
			setup([between, ...more, ...narrations(12, 8), mine, ...narrations(31, 6)]);
			expect(unseen()).toBe("Sussurros, 9 novos");
			click(quoteIn(30));
			expectReached(3);
			expect(unseen()).toBe("Sussurros, 8 novos");
			click(back()!);
			expectReached(30);
			expect(unseen()).toBe("Sussurros, 8 novos");
		});
	});
});

describe("StoryTabs for a player", () => {
	it("has no tab bar, and the whispers the player received stay in place", () => {
		setup(
			session.filter((event) => event.seq <= 3),
			{ mySeatId: "marina" },
		);
		expect(screen.queryByRole("tablist")).toBeNull();
		expect(within(log()).getByText("segredo 1")).toBeInTheDocument();
		expect(within(log()).queryByText(/estão sussurrando/)).toBeNull();
	});
});

describe("StoryTabs, drawn as buttons (G-02.2-8d)", () => {
	it("draws the active tab like 'Enviar', with the glow, and nothing of the line under it", () => {
		setup();
		expect(screen.getByRole("tablist")).toHaveAttribute("data-variant", "default");
		for (const item of screen.getAllByRole("tab")) {
			expect(item).toHaveClass(
				"data-[state=active]:bg-primary",
				"data-[state=active]:text-primary-foreground",
				"group-data-[variant=default]/tabs-list:data-[state=active]:shadow-(--glow-primary)",
				"data-[state=inactive]:bg-card",
			);
			// What components/ui/tabs.tsx would draw there instead.
			expect(item).not.toHaveClass("data-[state=active]:bg-background");
			expect(item).not.toHaveClass(
				"group-data-[variant=default]/tabs-list:data-[state=active]:shadow-sm",
			);
		}
	});
});

describe("StoryTabs, the counter of unseen whispers (UI-SPEC Contador na aba)", () => {
	const pill = () => whispersTab().querySelector("span");
	const between = (count: number, from = 1) =>
		Array.from({ length: count }, (_, i) => whisper(from + i, "lucas", ["marina"]));
	const scrollTo = (top: number) => {
		log().scrollTop = top;
		fireEvent.scroll(log());
	};

	it("shows no pill when there is nothing between players to see", () => {
		setup([said(1), whisper(2, "lucas", ["gm"]), whisper(3, "gm", ["bia"])]);
		expect(whispersTab()).toHaveAccessibleName("Sussurros");
		expect(pill()).toBeNull();
	});

	it.each([
		[1, "1", "Sussurros, 1 novo"],
		[2, "2", "Sussurros, 2 novos"],
		[9, "9", "Sussurros, 9 novos"],
		[10, "9+", "Sussurros, 10 novos"],
	])("with %i unseen shows '%s' in a neutral pill", (count, text, name) => {
		setup(between(count));
		expect(pill()?.textContent).toBe(text);
		expect(whispersTab()).toHaveAccessibleName(name);
		expect(pill()).toHaveClass("bg-secondary", "text-foreground", "h-5");
		expect(pill()).not.toHaveClass("bg-primary");
	});

	it("the whole flow: 3 unseen, 'Ver' opens and marks the first, the end of the list marks the rest", () => {
		setup();
		expect(whispersTab()).toHaveAccessibleName("Sussurros, 3 novos");
		expect(line()).toHaveTextContent("Lucas e Marina estão sussurrando (3) ·Ver");
		expect(document.body).not.toHaveTextContent("segredo 1");
		expect(screen.getByText("segredo 4")).toBeInTheDocument();
		expect(screen.getByText("segredo 5")).toBeInTheDocument();

		fireEvent.click(viewButton());
		for (const seq of [1, 2, 3, 4, 5]) {
			expect(screen.getByText(`segredo ${seq}`)).toBeInTheDocument();
		}
		expect(rowOf("segredo 1")).toHaveFocus();
		// 100px short of the end: only the whisper "Ver" reached counts as seen.
		expect(log().scrollTop).toBe(2 * ROW);
		expect(whispersTab()).toHaveAccessibleName("Sussurros, 2 novos");

		scrollTo(7 * ROW - 400);
		expect(whispersTab()).toHaveAccessibleName("Sussurros");
		expect(pill()).toBeNull();
		expect(fetchSpy).not.toHaveBeenCalled();
		expect(getChapterPageMock).not.toHaveBeenCalled();
	});

	it("opening the tab at the end sees everything loaded", async () => {
		setup();
		await userEvent.setup().click(whispersTab());
		expect(pill()).toBeNull();
	});

	it("sees everything at 80px from the end, and nothing new at 81px", () => {
		const store = setup([...between(3), whisper(4, "lucas", ["gm"]), whisper(5, "lucas", ["gm"])]);
		fireEvent.click(viewButton());
		expect(whispersTab()).toHaveAccessibleName("Sussurros, 2 novos");
		const end = 7 * ROW - 400;
		scrollTo(end - 81);
		expect(whispersTab()).toHaveAccessibleName("Sussurros, 2 novos");
		scrollTo(end - 80);
		expect(pill()).toBeNull();
		expect(store.getState().composer.storyTabByTable[TABLE_ID]).toBe("whispers");
	});

	it("counts what arrives in 'História'; in 'Sussurros', only what the reader is away from", async () => {
		const store = setup();
		const user = userEvent.setup();
		await user.click(whispersTab());
		await user.click(storyTab());
		receive(store, whisper(6, "lucas", ["bia"]), whisper(7, "gm", ["bia"]));
		expect(whispersTab()).toHaveAccessibleName("Sussurros, 1 novo");

		await user.click(whispersTab());
		expect(pill()).toBeNull();
		receive(store, whisper(8, "lucas", ["bia"]));
		expect(pill()).toBeNull();
		scrollTo(0);
		receive(store, whisper(9, "lucas", ["bia"]));
		expect(whispersTab()).toHaveAccessibleName("Sussurros, 1 novo");
	});

	it("'Ir para o fim' of a long session, in 'Sussurros': its last whispers, seen by being there", async () => {
		const store = setup([], { page: { hasMoreAfter: true } });
		// "História" is one compact line, so it asks for its next page by itself: not answered here.
		getChapterPageMock.mockReturnValue(new Promise(() => {}));
		const chosen = { tableId: TABLE_ID, number: 1 };
		act(() => {
			// Opened at its beginning, like any closed session.
			store.dispatch(
				chaptersUpdated({
					tableId: TABLE_ID,
					chapters: makeChapterList([makeChapter({ openedAt: T0, closedAt: T0 + 9000 })], 2),
				}),
			);
			store.dispatch(showChapter.pending("request", chosen));
			const first = makePage(between(8), { hasMoreAfter: true });
			store.dispatch(showChapter.fulfilled(first, "request", chosen));
		});
		const user = userEvent.setup();
		await user.click(whispersTab());
		getChapterPageMock.mockReset();
		getChapterPageMock.mockResolvedValue(makePage(between(8, 201), { hasMoreBefore: true }));
		await user.click(screen.getByRole("button", { name: "Ir para o fim" }));
		expect(getChapterPageMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 1);
		expect(screen.getByText("segredo 208")).toBeInTheDocument();
		// "Hoje" and eight whispers.
		expect(log().scrollTop).toBe(9 * ROW - 400);
		expect(pill()).toBeNull();
	});

	it("keeps what was seen after the app reloads; another table starts from its own record", async () => {
		setup();
		await userEvent.setup().click(whispersTab());
		cleanup();

		setup([...session, whisper(6, "lucas", ["marina"])]);
		expect(whispersTab()).toHaveAccessibleName("Sussurros, 1 novo");
		cleanup();

		setup(session, { tableId: "another-table" });
		expect(whispersTab()).toHaveAccessibleName("Sussurros, 3 novos");
	});

	it("keeps one record per session", () => {
		markWhispersSeen(TABLE_ID, 2, { through: 100 });
		setup();
		expect(whispersTab()).toHaveAccessibleName("Sussurros, 3 novos");
	});

	it("reads damaged storage as nothing seen", () => {
		localStorage.setItem(`rpg.seenWhispers@${platform.serverHost()}`, "{oops");
		setup();
		expect(whispersTab()).toHaveAccessibleName("Sussurros, 3 novos");
	});

	it("still clears the counter on screen when the storage is blocked", async () => {
		vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
			throw new DOMException("full", "QuotaExceededError");
		});
		setup();
		await userEvent.setup().click(whispersTab());
		expect(pill()).toBeNull();
	});
});
