import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Chapter } from "@rpg/core";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, getSnapshot } from "@/services/api";
import { makeStore } from "@/store/store";
import { chaptersUpdated, openTable, snapshotLoaded } from "@/store/tableSlice";
import { makeChapter, makeChapterList, makeSnapshot } from "@/test/fixtures";
import { ChapterList } from "./ChapterList";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, getSnapshot: vi.fn() };
});

const getSnapshotMock = vi.mocked(getSnapshot);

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
	const onChoose = vi.fn();
	render(
		<Provider store={store}>
			<ChapterList tableId={TABLE_ID} onChoose={onChoose} />
		</Provider>,
	);
	return { store, user: userEvent.setup(), onChoose };
}

function setup(items: Chapter[] = chapters) {
	const store = makeStore();
	store.dispatch(snapshotLoaded(makeSnapshot({ chapters: makeChapterList(items, 5) })));
	return renderList(store);
}

const rows = () => screen.queryAllByRole("listitem");
const rowButton = (name: string) => screen.getByTitle(name);

beforeEach(() => {
	getSnapshotMock.mockReset();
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
