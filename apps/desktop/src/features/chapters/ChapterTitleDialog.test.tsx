import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Chapter } from "@rpg/core";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, renameChapter } from "@/services/api";
import { makeStore } from "@/store/store";
import { snapshotLoaded } from "@/store/tableSlice";
import { makeChapter, makeChapterList, makeSnapshot } from "@/test/fixtures";
import { ChapterTitleDialog } from "./ChapterTitleDialog";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, renameChapter: vi.fn() };
});

const renameChapterMock = vi.mocked(renameChapter);
const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const chapter = makeChapter({ number: 2, title: "O porão", closedAt: 5 });

function setup(item: Chapter = chapter) {
	const store = makeStore();
	store.dispatch(snapshotLoaded(makeSnapshot({ chapters: makeChapterList([item], 3) })));
	const onOpenChange = vi.fn();
	render(
		<Provider store={store}>
			<ChapterTitleDialog
				tableId={TABLE_ID}
				chapter={item}
				open
				onOpenChange={onOpenChange}
				onClosed={() => {}}
			/>
		</Provider>,
	);
	return { store, user: userEvent.setup(), onOpenChange };
}

const field = () => screen.getByRole("textbox", { name: "Título" });
const save = () => screen.getByRole("button", { name: "Salvar título" });

beforeEach(() => {
	renameChapterMock.mockReset();
});

describe("ChapterTitleDialog (D5, Phase 2 D-14, D-35)", () => {
	it("opens with the current title, at most 60 characters, and says what an empty one means", () => {
		setup();
		expect(screen.getByRole("dialog", { name: "Título da Sessão 2" })).toBeInTheDocument();
		expect(field()).toHaveValue("O porão");
		expect(field()).toHaveAttribute("maxlength", "60");
		expect(field()).toHaveAccessibleDescription("Deixe vazio para ficar só “Sessão 2”.");
	});

	it("a session without a title opens with the field empty", () => {
		setup(makeChapter({ number: 2 }));
		expect(field()).toHaveValue("");
	});

	it("saves the new title, keeps the answer's list and closes", async () => {
		renameChapterMock.mockResolvedValue(makeChapterList([{ ...chapter, title: "A cripta" }], 4));
		const { store, user, onOpenChange } = setup();
		await user.clear(field());
		await user.type(field(), "A cripta{Enter}");
		expect(renameChapterMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 2, "A cripta");
		await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
		expect(store.getState().table.feed.chapters[0]!.title).toBe("A cripta");
	});

	it("an empty field goes back to 'Sessão {n}'", async () => {
		renameChapterMock.mockResolvedValue(makeChapterList([{ ...chapter, title: null }], 4));
		const { store, user } = setup();
		await user.clear(field());
		await user.click(save());
		expect(renameChapterMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, 2, "");
		await waitFor(() => expect(store.getState().table.feed.chapters[0]!.title).toBeNull());
	});

	it("is off with 'Salvando…' during the request", async () => {
		renameChapterMock.mockReturnValue(new Promise(() => {}));
		const { user } = setup();
		await user.click(save());
		expect(screen.getByRole("button", { name: "Salvando…" })).toBeDisabled();
	});

	it("a failure shows inside the dialog, keeps the text and the old title, and can be retried", async () => {
		renameChapterMock.mockRejectedValueOnce(new ApiError("network"));
		renameChapterMock.mockResolvedValueOnce(
			makeChapterList([{ ...chapter, title: "O porão fundo" }], 4),
		);
		const { store, user, onOpenChange } = setup();
		await user.type(field(), " fundo");
		await user.click(save());
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Não foi possível salvar o título. Tente de novo.",
		);
		expect(field()).toHaveValue("O porão fundo");
		expect(onOpenChange).not.toHaveBeenCalled();
		expect(store.getState().table.feed.chapters[0]!.title).toBe("O porão");

		await user.click(save());
		await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
	});

	it("'Manter título' closes without sending", async () => {
		const { user, onOpenChange } = setup();
		await user.type(field(), " novo");
		await user.click(screen.getByRole("button", { name: "Manter título" }));
		expect(onOpenChange).toHaveBeenCalledWith(false);
		expect(renameChapterMock).not.toHaveBeenCalled();
	});
});
