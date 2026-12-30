import { currentExcerpt, type CurrentEvent } from "@rpg/core";
import { Reply } from "lucide-react";
import { useContext, useRef, useSyncExternalStore } from "react";
import { LoadingDots } from "@/components/ui/loading-dots";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { SendError } from "@/features/composer/SendError";
import { useMessageTurn } from "@/features/feed/messageTurn";
import { seatNames } from "@/features/whisper/labels";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { JumpContext } from "./jumpContext";

const s = strings.reply;

const LINE =
	"flex h-8 w-fit max-w-full items-center gap-1 rounded-md border border-frame bg-card px-2 text-sm";

/** Outside a list nothing is ever looked for. */
const noSearch = () => () => {};

/**
 * FEED-11 (Phase 2.1 UI-SPEC "A resposta no feed e na Conversa"): what a message answers, in one
 * line between its header and its text: who wrote it, by the name of today, and what it says now
 * (core currentExcerpt). In a list it is a button that goes to that message (JumpContext); outside
 * one, only text. With no `reply` it draws nothing at all, so an answer to something this seat never
 * received looks like any other message, to a screen reader too.
 *
 * While the list looks for the original the icon gives place to the three dots, and a failure is
 * said below, always with the same sentence. `relative` keeps the sr-only text inside the feed's
 * scroll container.
 */
export function Citation({ event: { seq: from, reply } }: { event: CurrentEvent }) {
	const excerpt = useAppSelector(({ table }) => reply && currentExcerpt(table.feed, reply));
	const seats = useAppSelector(({ table }) => table.seats);
	const mySeatId = useAppSelector(({ table }) => table.mySeatId);
	const list = useContext(JumpContext);
	const status = useSyncExternalStore(
		list?.subscribe ?? noSearch,
		() => list?.statusOf(from) ?? "idle",
	);
	const buttonRef = useRef<HTMLButtonElement>(null);
	const quoteTurn = useMessageTurn("quote");
	const retryTurn = useMessageTurn("retry");
	if (reply === null || excerpt === null) return null;
	const mine = reply.seatId === mySeatId;
	const [name] = seatNames([reply.seatId], seats);
	const label = mine ? s.citationLabelMine(excerpt) : s.citationLabel(name!, excerpt);
	const searching = status === "searching";
	const quote = (
		<>
			{searching ? (
				<LoadingDots className="shrink-0 text-muted-foreground" />
			) : (
				<Reply className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
			)}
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
	const jump = () => list.jump(reply.seq, from);
	return (
		<div className="relative flex min-w-0 flex-col items-start gap-1">
			<TooltipProvider>
				<Tooltip>
					<TooltipTrigger asChild>
						<button
							ref={buttonRef}
							type="button"
							aria-label={s.citationJumpLabel(label)}
							aria-busy={searching || undefined}
							{...quoteTurn}
							className={`group/quote text-left hover:bg-secondary focus-visible:bg-secondary ${LINE}`}
							onClick={jump}
						>
							{quote}
						</button>
					</TooltipTrigger>
					<TooltipContent>{s.citationTooltip}</TooltipContent>
				</Tooltip>
			</TooltipProvider>
			{searching && <span className="sr-only">{s.searching}</span>}
			{status === "failed" && (
				<SendError
					error={s.jumpFailed}
					retryProps={retryTurn}
					onRetry={() => {
						// "Tentar novamente" goes away with the click.
						buttonRef.current?.focus({ preventScroll: true });
						jump();
					}}
				/>
			)}
		</div>
	);
}
