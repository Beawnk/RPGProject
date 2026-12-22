import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Chapter } from "@rpg/core";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiError, getSnapshot, reopenChapter } from "@/services/api";
import { makeStore } from "@/store/store";
import { chaptersUpdated, openTable, snapshotLoaded } from "@/store/tableSlice";
import {
	makeChapter,
	makeChapterList,
	makeSeat,
	makeSeatList,
	makeSnapshot,
} from "@/test/fixtures";
import { ChapterList } from "./ChapterList";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, getSnapshot: vi.fn(), reopenChapter: vi.fn() };
});

const getSnapshotMock = vi.mocked(getSnapshot);
const reopenChapterMock = vi.mocked(reopenChapter);

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const at = (month: number, day: number, hour = 20, year = 2026) =>
	new Date(year, month - 1, day, hour).getTime();

const chapters: Chapter[] = [
	makeChapter({ number: 1, openedAt: at(11, 30), closedAt: at(12, 2) }),
	makeChapter({ number: 2, openedAt: at(12, 5), closedAt: at(12, 5, 23) }),
	makeChapter({ number: 3, title: "A cripta", openedAt: at(12, 8), closedAt: at(12, 10) }),
	makeChapter({ number: 4, title: "O porão", openedAt: at(12, 12) }),
];

function renderList(store = makeStore()) {
	const actions = { onChoose: vi.fn(), onOpenNext: vi.fn(), onEditTitle: vi.fn() };
	render(
		<Provider store={store}>
			<TooltipProvider>
				<ChapterList tableId={TABLE_ID} {...actions} />
			</TooltipProvider>
		</Provider>,
	);
	return { store, user: userEvent.setup(), ...actions };
}

const seats = [makeSeat(), makeSeat({ id: "p1", role: "player", displayName: "Ana" })];

function setup(items: Chapter[] = chapters, mySeatId: "gm" | "p1" = "p1") {
	const store = makeStore();
	const list = makeChapterList(items, 5);
	store.dispatch(
		snapshotLoaded(makeSnapshot({ mySeatId, seats: makeSeatList(seats), chapters: list })),
	);
	return renderList(store);
}

const rows = () => screen.queryAllByRole("listitem");
const rowButton = (name: string) => screen.getByTitle(name);

beforeEach(() => {
	getSnapshotMock.mockReset();
	reopenChapterMock.mockReset();
	vi.useFakeTimers({ toFake: ["Date"], now: at(12, 22) });
});
afterEach(() => {
	vi.useRealTimers();
});

describe("ChapterList (FEED-06, Phase 2 D-13)", () => {
	it("lists every session, newest first, with its name and dates", () => {
		setup();
		expect(screen.getByRole("navigation", { name: "Sessões da mesa" })).toBeInTheDocument();
		expect(rows().map((row) => row.textContent)).toEqual([
			"Sessão 4: O porãoabertaaberta desde 12 de dezembro",
			"Sessão 3: A cripta8 a 10 de dezembro",
			"Sessão 25 de dezembro",
			"Sessão 130 de novembro a 2 de dezembro",
		]);
	});

	it("only the open session has the badge 'aberta'", () => {
		setup();
		expect(screen.getAllByText("aberta", { selector: "[data-slot=badge]" })).toHaveLength(1);
		expect(within(rows()[0]!).getByText("aberta")).toBeInTheDocument();
	});

	it("marks the session on screen, and only it", () => {
		setup();
		expect(rowButton("Sessão 4: O porão")).toHaveAttribute("aria-current", "true");
		expect(rows()[0]).toHaveClass("bg-accent", "border-foreground");
		for (const row of rows().slice(1)) {
			expect(within(row).getByRole("button")).not.toHaveAttribute("aria-current");
			expect(row).not.toHaveClass("bg-accent");
			expect(row).toHaveClass("border-transparent");
		}
	});

	it("choosing a row says which session", async () => {
		const { user, onChoose } = setup();
		await user.click(rowButton("Sessão 2"));
		expect(onChoose).toHaveBeenCalledExactlyOnceWith(2);
	});

	it("follows the table live: a closing and a new session", () => {
		const { store } = setup();
		const next = makeChapterList(
			[
				...chapters.slice(0, 3),
				{ ...chapters[3]!, closedAt: at(12, 20) },
				makeChapter({ number: 5, openedAt: at(12, 20) }),
			],
			6,
		);
		act(() => {
			store.dispatch(chaptersUpdated({ tableId: TABLE_ID, chapters: next }));
		});
		expect(
			rows()
				.slice(0, 2)
				.map((row) => row.textContent),
		).toEqual([
			"Sessão 5abertaaberta desde 20 de dezembro",
			"Sessão 4: O porão12 a 20 de dezembro",
		]);
	});

	it("a table with no session says so", () => {
		setup([]);
		expect(screen.getByText("Nenhuma sessão ainda.")).toBeInTheDocument();
		expect(rows()).toHaveLength(0);
	});

	it("while the table opens shows three 56px skeletons", () => {
		renderList();
		const skeletons = screen.getByTestId("chapters-skeleton").children;
		expect(skeletons).toHaveLength(3);
		for (const skeleton of skeletons) expect(skeleton).toHaveClass("h-14");
		expect(screen.queryByText("Nenhuma sessão ainda.")).toBeNull();
	});

	it("without connection explains it, and 'Tentar de novo' opens the table again", async () => {
		const store = makeStore();
		getSnapshotMock.mockRejectedValueOnce(new ApiError("network"));
		await store.dispatch(openTable(TABLE_ID));
		const { user } = renderList(store);
		expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar as sessões.");
		expect(rows()).toHaveLength(0);

		getSnapshotMock.mockResolvedValue(makeSnapshot({ chapters: makeChapterList(chapters, 5) }));
		await user.click(screen.getByRole("button", { name: "Tentar de novo" }));
		expect(await screen.findAllByRole("listitem")).toHaveLength(4);
		expect(getSnapshotMock).toHaveBeenCalledTimes(2);
	});
});

describe("ChapterList for the GM (Phase 2 D-16, D-35)", () => {
	const closed = chapters.map((chapter) => ({
		...chapter,
		closedAt: chapter.closedAt ?? at(12, 20),
	}));
	const footer = () =>
		screen
			.queryAllByRole("button", { name: /^(Abrir|Reabrir) Sessão/ })
			.map((button) => button.textContent);
	const pencils = () => screen.queryAllByRole("button", { name: /^Trocar título/ });

	it("always offers the next session, even with one open; reopening only with none", () => {
		setup(chapters, "gm");
		expect(footer()).toEqual(["Abrir Sessão 5"]);
	});

	it("with every session closed offers to reopen the last one too", () => {
		setup(closed, "gm");
		expect(footer().sort()).toEqual(["Abrir Sessão 5", "Reabrir Sessão 4"]);
	});

	it("a table with no session: 'Abrir Sessão 1'", async () => {
		const { user, onOpenNext } = setup([], "gm");
		expect(screen.getByText("Nenhuma sessão ainda.")).toBeInTheDocument();
		expect(footer()).toEqual(["Abrir Sessão 1"]);
		await user.click(screen.getByRole("button", { name: "Abrir Sessão 1" }));
		expect(onOpenNext).toHaveBeenCalledTimes(1);
	});

	it("a player has no footer and no pencil, with or without an open session", () => {
		setup(closed, "p1");
		expect(footer()).toEqual([]);
		expect(pencils()).toEqual([]);
	});

	it("there is no footer while the sessions are not known", () => {
		renderList();
		expect(footer()).toEqual([]);
	});

	it("each row, open or closed, has its pencil beside the main button, 44px and never squeezed", async () => {
		const { user, onEditTitle, onChoose } = setup(chapters, "gm");
		expect(pencils().map((pencil) => pencil.getAttribute("aria-label"))).toEqual([
			"Trocar título da Sessão 4",
			"Trocar título da Sessão 3",
			"Trocar título da Sessão 2",
			"Trocar título da Sessão 1",
		]);
		const [open, third] = pencils();
		expect(open!.parentElement).toBe(rows()[0]);
		expect(open).toHaveClass("size-11", "shrink-0");
		await user.click(third!);
		expect(onEditTitle).toHaveBeenCalledExactlyOnceWith(chapters[2]);
		expect(onChoose).not.toHaveBeenCalled();
	});

	it("a 60-character title is cut after 2 lines, with the whole name in the title", () => {
		const title = "Um título de sessão bem comprido com sessenta caracteres ok!";
		expect([...title]).toHaveLength(60);
		setup([makeChapter({ number: 1, title, openedAt: at(12, 12) })], "gm");
		// The classes only: how it looks was measured in the browser, and the author checks it.
		expect(screen.getByText(`Sessão 1: ${title}`)).toHaveClass("line-clamp-2", "min-w-0");
		expect(rowButton(`Sessão 1: ${title}`)).toHaveClass("min-w-0");
	});

	it("many sessions scroll by themselves above the fixed footer", () => {
		const many = Array.from({ length: 40 }, (_, i) =>
			makeChapter({ number: i + 1, openedAt: at(12, 1), closedAt: at(12, 1) }),
		);
		setup(many, "gm");
		const scroller = screen.getByRole("list").parentElement!;
		expect(scroller).toHaveClass("overflow-y-auto", "min-h-0");
		expect(scroller).not.toContainElement(screen.getByRole("button", { name: "Abrir Sessão 41" }));
	});

	it("reopens the last session at once; a failure shows above the buttons and can be retried", async () => {
		reopenChapterMock.mockRejectedValueOnce(new ApiError("network"));
		const { store, user } = setup(closed, "gm");
		await user.click(screen.getByRole("button", { name: "Reabrir Sessão 4" }));
		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("Não foi possível mudar a sessão. Tente de novo.");
		for (const name of ["Abrir Sessão 5", "Reabrir Sessão 4"]) {
			const button = screen.getByRole("button", { name });
			expect(alert.compareDocumentPosition(button)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
		}
		expect(store.getState().table.feed.chapters).toEqual(closed);

		reopenChapterMock.mockResolvedValue(makeChapterList(chapters, 6));
		await user.click(screen.getByRole("button", { name: "Tentar de novo" }));
		expect(await screen.findByText("aberta")).toBeInTheDocument();
		expect(footer()).toEqual(["Abrir Sessão 5"]);
		expect(reopenChapterMock).toHaveBeenCalledWith(TABLE_ID, 4);
	});
});
