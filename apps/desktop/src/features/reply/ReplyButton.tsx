import { channelOf, type CurrentEvent } from "@rpg/core";
import { cn } from "cn";
import { Reply } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { MESSAGE_ACTION, MESSAGE_ACTION_CLASS } from "@/features/feed/messageAction";
import { useMessageTurn } from "@/features/feed/messageTurn";
import { seatNames } from "@/features/whisper/labels";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { useReply } from "./useReply";

const s = strings.reply;

/**
 * "Responder", the first of a message's actions (Phase 2.1 UI-SPEC "Opções da mensagem"), on mine
 * and on everybody else's. It shows with them (messageAction.ts), at the size of the pencil beside
 * it; MessageActions draws it only where messageOptions says so.
 */
export function ReplyButton({ event }: { event: CurrentEvent }) {
	const { tableId, seats, mySeatId } = useAppSelector((state) => state.table);
	const { start, sending } = useReply(tableId ?? "", channelOf(event));
	const inTurn = useMessageTurn("reply");
	if (tableId === null) return null;
	const [name] = seatNames([event.seatId], seats);
	return (
		<TooltipProvider>
			<Tooltip>
				{/* The focus goes to the composer and never comes back here by itself. */}
				<TooltipTrigger asChild onFocus={(event) => event.preventDefault()}>
					<Button
						type="button"
						variant="ghost"
						size="icon-sm"
						aria-label={event.seatId === mySeatId ? s.buttonMine : s.button(name!)}
						// It looks the same: a send is short, and the whole list would blink.
						aria-disabled={sending || undefined}
						{...MESSAGE_ACTION}
						{...inTurn}
						className={cn(
							MESSAGE_ACTION_CLASS,
							"-my-1.5 text-muted-foreground hover:text-foreground pointer-coarse:-my-3 pointer-coarse:size-11",
						)}
						onClick={() => start(event)}
					>
						<Reply aria-hidden="true" />
					</Button>
				</TooltipTrigger>
				<TooltipContent>{s.buttonTooltip}</TooltipContent>
			</Tooltip>
		</TooltipProvider>
	);
}
