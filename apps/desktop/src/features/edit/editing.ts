import type { Editing } from "@/store/composerSlice";
import { useAppSelector } from "@/store/hooks";

/** The box of the open edit: there is one at a time. */
export const EDIT_BOX_ID = "edit-box";

/** "Editar mensagem" of a message: where the focus goes back to when its edit ends. */
export const editButtonId = (seq: number) => `edit-message-${seq}`;

/** The open edit of this message, or null when its text is just shown. */
export function useEditingOf(seq: number): Editing | null {
	return useAppSelector(({ composer, table }) => {
		const { editing } = composer;
		return editing?.seq === seq && editing.tableId === table.tableId ? editing : null;
	});
}
