import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Chapter } from "@rpg/core";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, reopenChapter } from "@/services/api";
import { makeStore } from "@/store/store";
import { snapshotLoaded } from "@/store/tableSlice";
import { makeChapter, makeChapterList, makeSnapshot } from "@/test/fixtures";
import { StoryNotice } from "./StoryNotice";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, reopenChapter: vi.fn() };
});

const reopenChapterMock = vi.mocked(reopenChapter);

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const closed = [
	makeChapter({ number: 1, closedAt: 2 }),
	makeChapter({ number: 2, openedAt: 3, closedAt: 4 }),
];
const reopened = [closed[0]!, { ...closed[1]!, closedAt: null }];

function setup(role: "gm" | "player", chapters: Chapter[], onOpenChapter = vi.fn()) {
	const store = makeStore();
	store.dispatch(snapshotLoaded(makeSnapshot({ chapters: makeChapterList(chapters, 4) })));
	render(
		<Provider store={store}>
			<StoryNotice
				tableId={TABLE_ID}
				role={role}
				chapters={chapters}
				onOpenChapter={onOpenChapter}
			/>
		</Provider>,
	);
	return { store, user: userEvent.setup(), onOpenChapter };
}

const buttons = () => screen.queryAllByRole("button").map((button) => button.textContent);

beforeEach(() => {
	reopenChapterMock.mockReset();
});

describe("StoryNotice (Phase 2 D-15, UI-SPEC 'Compositor da história fora de uma sessão aberta')", () => {
	it("GM, no session: tells them the story starts when they open Sessão 1, no buttons", () => {
		setup("gm", []);
		expect(screen.getByText("A história começa quando você abrir a Sessão 1.")).toBeInTheDocument();
		expect(buttons()).toEqual([]);
	});

	it("player, no session: points to the GM and the Conversa", () => {
		setup("player", []);
		expect(
			screen.getByText(
				"A história começa quando o mestre abrir a Sessão 1. Enquanto isso, use a Conversa.",
			),
		).toBeInTheDocument();
		expect(buttons()).toEqual([]);
	});

	it("GM, last session closed: says so and offers 'Abrir Sessão {n+1}', which opens D4", async () => {
		const { user, onOpenChapter } = setup("gm", closed);
		expect(
			screen.getByText("A Sessão 2 foi encerrada. Abra a próxima para o grupo voltar a escrever."),
		).toBeInTheDocument();
		expect(buttons()).toEqual(["Abrir Sessão 3", "Reabrir Sessão 2"]);
		await user.click(screen.getByRole("button", { name: "Abrir Sessão 3" }));
		expect(onOpenChapter).toHaveBeenCalledTimes(1);
	});

	it("player, last session closed: says the story continues when the GM opens the next one", () => {
		setup("player", closed);
		expect(
			screen.getByText(
				"A Sessão 2 foi encerrada. A história continua quando o mestre abrir a próxima. Enquanto isso, use a Conversa.",
			),
		).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /Sessão/ })).toBeNull();
	});
});

describe("'Reabrir Sessão {n}' (Phase 2 D-16)", () => {
	it("reopens the last closed session at the first click, with no confirmation", async () => {
		reopenChapterMock.mockResolvedValue(makeChapterList(reopened, 5));
		const { store, user } = setup("gm", closed);
		await user.click(screen.getByRole("button", { name: "Reabrir Sessão 2" }));
		expect(reopenChapterMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 2);
		await waitFor(() => expect(store.getState().table.feed.chapters).toEqual(reopened));
	});

	it("shows its error above the button, and 'Tentar de novo' tries again", async () => {
		reopenChapterMock.mockRejectedValueOnce(new ApiError("network"));
		reopenChapterMock.mockResolvedValueOnce(makeChapterList(reopened, 5));
		const { store, user } = setup("gm", closed);
		await user.click(screen.getByRole("button", { name: "Reabrir Sessão 2" }));
		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("Não foi possível mudar a sessão. Tente de novo.");
		const button = screen.getByRole("button", { name: "Reabrir Sessão 2" });
		expect(alert.compareDocumentPosition(button)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
		expect(button).toBeEnabled();

		await user.click(screen.getByRole("button", { name: "Tentar de novo" }));
		await waitFor(() => expect(store.getState().table.feed.chapters).toEqual(reopened));
		expect(screen.queryByRole("alert")).toBeNull();
	});
});
