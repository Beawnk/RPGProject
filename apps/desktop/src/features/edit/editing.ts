import { normalizeText, textsOf, type CurrentEvent } from "@rpg/core";
import type { FeedRow } from "@/features/feed/rows";
import { editStarted, type EditOrigin, type Editing } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

/** The first box of the open edit: there is one edit at a time. */
export const EDIT_BOX_ID = "edit-box";

/** "Editar mensagem" of a message: where the focus goes back to when its edit ends. */
export const editButtonId = (seq: number) => `edit-message-${seq}`;

/** "editada" of a message: where the focus goes back to when its versions close. */
export const editedMarkId = (seq: number) => `edited-message-${seq}`;

/**
 * Whether the boxes say what these texts say, block by block (the server trims and normalizes each
 * one).
 */
export const sameTexts = (boxes: readonly string[], texts: readonly string[]): boolean =>
	boxes.length === texts.length && boxes.every((box, i) => normalizeText(box) === texts[i]);

/** Whether saving would change the message the edit started from. */
export const isChanged = ({ original, texts }: Pick<Editing, "original" | "texts">): boolean =>
	!sameTexts(texts, original);

/** The open edit of this message, or null when its text is just shown. */
export function useEditingOf(seq: number): Editing | null {
	return useAppSelector(({ composer, table }) => {
		const { editing } = composer;
		return editing?.seq === seq && editing.tableId === table.tableId ? editing : null;
	});
}

/** Whether the open edit is of a message of this list. */
export function useIsEditingIn(rows: readonly FeedRow[]): boolean {
	const seq = useAppSelector(({ composer, table }) =>
		composer.editing?.tableId === table.tableId ? composer.editing?.seq : undefined,
	);
	return seq !== undefined && rows.some((row) => row.kind === "event" && row.event.seq === seq);
}

/**
 * Opens the edit of a message, from its pencil or from the menu of a held message. One edit at a
 * time: an open one with a new text is not thrown away, the focus goes back to it. When its box is
 * not on screen (another tab, a closed Sheet) there is nothing to go back to, so it gives way
 * instead of leaving a button that does nothing.
 */
export function useStartEdit(event: CurrentEvent) {
	const dispatch = useAppDispatch();
	const tableId = useAppSelector((state) => state.table.tableId);
	const editing = useAppSelector((state) => state.composer.editing);
	return (openedFrom: EditOrigin) => {
		if (tableId === null) return;
		const box = document.getElementById(EDIT_BOX_ID);
		if (editing && box && (editing.seq === event.seq || isChanged(editing))) {
			box.focus();
			return;
		}
		const texts = textsOf(event.blocks);
		dispatch(editStarted({ tableId, seq: event.seq, texts, openedFrom }));
	};
}
