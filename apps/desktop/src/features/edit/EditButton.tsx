import type { CurrentEvent } from "@rpg/core";
import { cn } from "cn";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { MESSAGE_ACTION, MESSAGE_ACTION_CLASS } from "@/features/feed/messageAction";
import { useIsPreview } from "@/features/feed/messagePreview";
import { useMessageTurn } from "@/features/feed/messageTurn";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { editButtonId, useStartEdit } from "./editing";

const s = strings.edit;

/**
 * UI-SPEC "Botão de editar": MessageActions draws it only on what this seat may edit now. It shows
 * when a message's actions do (messageAction.ts): 32px, with the negative margin that keeps the
 * header as tall as its text. What it does is useStartEdit.
 */
export function EditButton({ event }: { event: CurrentEvent }) {
	const tableId = useAppSelector((state) => state.table.tableId);
	const start = useStartEdit(event);
	const preview = useIsPreview();
	const inTurn = useMessageTurn("edit");
	if (tableId === null) return null;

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
						id={preview ? undefined : editButtonId(event.seq)}
						variant="ghost"
						size="icon-sm"
						aria-label={s.button}
						{...MESSAGE_ACTION}
						{...inTurn}
						className={cn(
							MESSAGE_ACTION_CLASS,
							"-my-1.5 text-muted-foreground hover:text-foreground pointer-coarse:-my-3 pointer-coarse:size-11",
						)}
						onClick={() => start("pencil")}
					>
						<Pencil aria-hidden="true" />
					</Button>
				</TooltipTrigger>
				<TooltipContent>{s.buttonTooltip}</TooltipContent>
			</Tooltip>
		</TooltipProvider>
	);
}
