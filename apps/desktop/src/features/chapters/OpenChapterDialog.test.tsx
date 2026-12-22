import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { OpenedChapter } from "@rpg/core";
import { useState } from "react";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, openChapter } from "@/services/api";
import { makeStore, type AppStore } from "@/store/store";
import { snapshotLoaded } from "@/store/tableSlice";
import { makeChapter, makeChapterList, makeSnapshot } from "@/test/fixtures";
import { OpenChapterDialog } from "./OpenChapterDialog";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, openChapter: vi.fn() };
});

const openChapterMock = vi.mocked(openChapter);
const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
/** Stand-in for the story composer's box (D4 hands the focus to it). */
const COMPOSER = "compositor";
const OPEN_ERROR = "Não foi possível abrir a sessão. Tente de novo.";

function answer(number = 1, revision = 1): OpenedChapter {
	return { number, chapters: makeChapterList([makeChapter({ number })], revision) };
}

function setup(onOpenChange = vi.fn()): {
	store: AppStore;
	user: ReturnType<typeof userEvent.setup>;
	onOpenChange: typeof onOpenChange;
} {
	const store = makeStore();
	store.dispatch(snapshotLoaded(makeSnapshot({ chapters: makeChapterList([], 0) })));
	render(
		<Provider store={store}>
			<textarea id="story-composer" aria-label={COMPOSER} />
			<OpenChapterDialog tableId={TABLE_ID} number={1} open onOpenChange={onOpenChange} />
		</Provider>,
	);
	return { store, user: userEvent.setup(), onOpenChange };
}

beforeEach(() => {
	openChapterMock.mockReset();
});

describe("OpenChapterDialog (D4, no session open)", () => {
	it("shows the title, the optional title field with its helper and both buttons", () => {
		setup();
		expect(screen.getByRole("dialog", { name: "Abrir a Sessão 1" })).toBeInTheDocument();
		expect(screen.getByLabelText("Título da sessão (opcional)")).toHaveAttribute(
			"placeholder",
			"Ex.: O porão",
		);
		expect(
			screen.getByText("Aparece como “Sessão 1: O porão”. Dá para trocar depois."),
		).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Voltar sem abrir" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Abrir Sessão 1" })).toBeInTheDocument();
	});

	it("sends the typed title, keeps the answer's list and closes", async () => {
		openChapterMock.mockResolvedValue(answer());
		const { store, user, onOpenChange } = setup();
		await user.type(screen.getByLabelText("Título da sessão (opcional)"), "O porão");
		await user.click(screen.getByRole("button", { name: "Abrir Sessão 1" }));

		expect(openChapterMock).toHaveBeenCalledWith(TABLE_ID, {
			title: "O porão",
			clientCmdId: expect.stringMatching(/^[A-Za-z0-9_-]{16,64}$/),
		});
		expect(onOpenChange).toHaveBeenCalledWith(false);
		expect(store.getState().table.feed.chapters.map((c) => c.number)).toEqual([1]);
		expect(store.getState().table.feed.chaptersRevision).toBe(1);
	});

	it("turns the button off with 'Abrindo…' while the request is in flight", async () => {
		openChapterMock.mockReturnValue(new Promise(() => {}));
		const { user } = setup();
		await user.click(screen.getByRole("button", { name: "Abrir Sessão 1" }));
		const button = screen.getByRole("button", { name: "Abrindo…" });
		expect(button).toBeDisabled();
	});

	it("on failure shows the error, keeps the title and retries with the same clientCmdId", async () => {
		openChapterMock.mockRejectedValueOnce(new ApiError("network"));
		openChapterMock.mockResolvedValueOnce(answer());
		const { user, onOpenChange } = setup();
		const field = screen.getByLabelText("Título da sessão (opcional)");
		await user.type(field, "A cripta");
		await user.click(screen.getByRole("button", { name: "Abrir Sessão 1" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(OPEN_ERROR);
		expect(field).toHaveValue("A cripta");
		expect(onOpenChange).not.toHaveBeenCalled();

		await user.click(screen.getByRole("button", { name: "Abrir Sessão 1" }));
		const [first, second] = openChapterMock.mock.calls;
		expect(second![1].clientCmdId).toBe(first![1].clientCmdId);
		expect(onOpenChange).toHaveBeenCalledWith(false);
	});

	it("closes without sending on 'Voltar sem abrir'", async () => {
		const { user, onOpenChange } = setup();
		await user.click(screen.getByRole("button", { name: "Voltar sem abrir" }));
		expect(onOpenChange).toHaveBeenCalledWith(false);
		expect(openChapterMock).not.toHaveBeenCalled();
	});
});

describe("OpenChapterDialog focus (D4 success)", () => {
	function Controlled({ store }: { store: AppStore }) {
		const [open, setOpen] = useState(true);
		return (
			<Provider store={store}>
				<textarea id="story-composer" aria-label={COMPOSER} />
				<OpenChapterDialog tableId={TABLE_ID} number={1} open={open} onOpenChange={setOpen} />
			</Provider>
		);
	}

	it("hands the focus to the story composer after the session opens", async () => {
		openChapterMock.mockResolvedValue(answer());
		const store = makeStore();
		store.dispatch(snapshotLoaded(makeSnapshot({ chapters: makeChapterList([], 0) })));
		render(<Controlled store={store} />);
		await userEvent.setup().click(screen.getByRole("button", { name: "Abrir Sessão 1" }));
		await waitFor(() => expect(screen.getByLabelText(COMPOSER)).toHaveFocus());
		expect(screen.queryByRole("dialog")).toBeNull();
	});
});
