import { editRefusal, type CurrentEvent } from "@rpg/core";
import { cn } from "cn";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { MESSAGE_ACTION, MESSAGE_ACTION_CLASS } from "@/features/feed/messageAction";
import { editStarted } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { EDIT_BOX_ID, editButtonId, isChanged } from "./editing";

const s = strings.edit;

/**
 * UI-SPEC "Botão de editar": only on what this seat may edit now (core editRefusal, the rule the
 * server applies), at the end of the header. It shows when a message's actions do
 * (messageAction.ts). 32px with a mouse and 44px on touch; the negative margin keeps the header as
 * tall as its text.
 *
 * One edit at a time: an open one with a new text is not thrown away, the focus goes back to it.
 * When its box is not on screen (another tab, a closed Sheet) there is nothing to go back to, so
 * it gives way instead of leaving a button that does nothing.
 */
export function EditButton({ event }: { event: CurrentEvent }) {
	const dispatch = useAppDispatch();
	const { tableId, mySeatId, feed } = useAppSelector((state) => state.table);
	const editing = useAppSelector((state) => state.composer.editing);
	if (tableId === null || mySeatId === null) return null;
	const refusal = editRefusal({ original: event, seatId: mySeatId, chapters: feed.chapters });
	if (refusal !== null) return null;

	function start(button: HTMLButtonElement) {
		const box = document.getElementById(EDIT_BOX_ID);
		if (editing && box && (editing.seq === event.seq || isChanged(editing))) {
			box.focus();
			return;
		}
		// The box takes the focus from here (EditBox); not every browser focuses a clicked button.
		button.focus();
		dispatch(editStarted({ tableId: tableId!, seq: event.seq, text: event.body }));
	}

	return (
		<TooltipProvider>
			<Tooltip>
				<TooltipTrigger
					asChild
					// The focus comes back here when an edit ends, and the tip would stay with it.
					onFocus={(event) => event.preventDefault()}
				>
					<Button
						type="button"
						id={editButtonId(event.seq)}
						variant="ghost"
						size="icon-sm"
						aria-label={s.button}
						{...MESSAGE_ACTION}
						className={cn(
							MESSAGE_ACTION_CLASS,
							"-my-1.5 ml-auto text-muted-foreground hover:text-foreground pointer-coarse:-my-3 pointer-coarse:size-11",
						)}
						onClick={({ currentTarget }) => start(currentTarget)}
					>
						<Pencil aria-hidden="true" />
					</Button>
				</TooltipTrigger>
				<TooltipContent>{s.buttonTooltip}</TooltipContent>
			</Tooltip>
		</TooltipProvider>
	);
}
