import { currentExcerpt, type CurrentEvent } from "@rpg/core";
import { Reply } from "lucide-react";
import { useContext } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { seatNames } from "@/features/whisper/labels";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { JumpContext } from "./jumpContext";

const s = strings.reply;

const LINE =
	"flex h-8 w-fit max-w-full items-center gap-1 rounded-md border border-frame bg-card px-2 text-sm";

/**
 * FEED-11 (Phase 2.1 UI-SPEC "A resposta no feed e na Conversa"): what a message answers, in one
 * line between its header and its text: who wrote it, by the name of today, and what it says now
 * (core currentExcerpt). In a list it is a button that goes to that message (JumpContext); outside
 * one, only text. With no `reply` it draws nothing at all, so an answer to something this seat never
 * received looks like any other message, to a screen reader too. `relative` keeps the sr-only text
 * inside the feed's scroll container.
 */
export function Citation({ event: { seq: from, reply } }: { event: CurrentEvent }) {
	const excerpt = useAppSelector(({ table }) => reply && currentExcerpt(table.feed, reply));
	const seats = useAppSelector(({ table }) => table.seats);
	const mySeatId = useAppSelector(({ table }) => table.mySeatId);
	const list = useContext(JumpContext);
	if (reply === null || excerpt === null) return null;
	const mine = reply.seatId === mySeatId;
	const [name] = seatNames([reply.seatId], seats);
	const label = mine ? s.citationLabelMine(excerpt) : s.citationLabel(name!, excerpt);
	const quote = (
		<>
			<Reply className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
			<span aria-hidden="true" className="min-w-0 truncate">
				<bdi className="font-semibold text-foreground">{mine ? s.citationMine : name}</bdi>
				<span className="ml-1 font-medium text-muted-foreground group-hover/quote:text-foreground group-focus-visible/quote:text-foreground">
					{excerpt}
				</span>
			</span>
		</>
	);
	if (list === null) {
		return (
			<div className={`relative ${LINE}`}>
				<span className="sr-only">{label}</span>
				{quote}
			</div>
		);
	}
	return (
		<TooltipProvider>
			<Tooltip>
				<TooltipTrigger asChild>
					<button
						type="button"
						aria-label={s.citationJumpLabel(label)}
						className={`group/quote text-left hover:bg-secondary focus-visible:bg-secondary ${LINE}`}
						onClick={() => list.jump(reply.seq, from)}
					>
						{quote}
					</button>
				</TooltipTrigger>
				<TooltipContent>{s.citationTooltip}</TooltipContent>
			</Tooltip>
		</TooltipProvider>
	);
}
