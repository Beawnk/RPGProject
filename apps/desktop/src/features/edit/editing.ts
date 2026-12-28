import { normalizeText } from "@rpg/core";
import type { FeedRow } from "@/features/feed/rows";
import type { Editing } from "@/store/composerSlice";
import { useAppSelector } from "@/store/hooks";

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
