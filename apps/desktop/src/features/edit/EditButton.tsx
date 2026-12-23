import { editRefusal, type CurrentEvent } from "@rpg/core";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { editStarted } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { editButtonId } from "./editing";

const s = strings.edit;

/**
 * UI-SPEC "Botão de editar": only on what this seat may edit now (core editRefusal, the rule the
 * server applies), always in sight, at the end of the header. 32px with a mouse and 44px on touch;
 * the negative margin keeps the header as tall as its text.
 */
export function EditButton({ event }: { event: CurrentEvent }) {
	const dispatch = useAppDispatch();
	const { tableId, mySeatId, feed } = useAppSelector((state) => state.table);
	if (tableId === null || mySeatId === null) return null;
	const refusal = editRefusal({ original: event, seatId: mySeatId, chapters: feed.chapters });
	if (refusal !== null) return null;

	return (
		<TooltipProvider>
			<Tooltip>
				<TooltipTrigger asChild>
					<Button
						type="button"
						id={editButtonId(event.seq)}
						variant="ghost"
						size="icon-sm"
						aria-label={s.button}
						className="-my-1.5 ml-auto text-muted-foreground hover:text-foreground pointer-coarse:-my-3 pointer-coarse:size-11"
						onClick={() => dispatch(editStarted({ tableId, seq: event.seq, text: event.body }))}
					>
						<Pencil aria-hidden="true" />
					</Button>
				</TooltipTrigger>
				<TooltipContent>{s.buttonTooltip}</TooltipContent>
			</Tooltip>
		</TooltipProvider>
	);
}
