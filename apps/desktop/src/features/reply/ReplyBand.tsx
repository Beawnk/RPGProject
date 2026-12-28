import { currentExcerpt, type Channel } from "@rpg/core";
import { Reply, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { seatNames } from "@/features/whisper/labels";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { useReply } from "./useReply";

const s = strings.reply;

/**
 * Phase 2.1 UI-SPEC 'Faixa "Respondendo a"': at the top of a composer with an answer in progress,
 * whose message it is and what it says now, in one line, and the way out. All of it in
 * `--foreground`: the secondary text is too faint over `--frame`.
 */
export function ReplyBand({ tableId, channel }: { tableId: string; channel: Channel }) {
	const { reply, sending, cancel } = useReply(tableId, channel);
	const { feed, seats, mySeatId } = useAppSelector((state) => state.table);
	if (!reply) return null;
	const { seq, seatId } = reply.original;
	const [name] = seatNames([seatId], seats);
	return (
		<div className="flex h-9 items-center gap-1 rounded-md bg-frame pl-2 text-sm font-medium text-foreground">
			<Reply className="size-4 shrink-0" aria-hidden="true" />
			<p className="min-w-0 flex-1 truncate">
				{seatId === mySeatId ? (
					s.bandMine
				) : (
					<>
						{s.band}
						<bdi className="font-semibold">{name}</bdi>
					</>
				)}
				<span className="ml-2">{currentExcerpt(feed, { ...reply, seq })}</span>
			</p>
			<Tooltip>
				<TooltipTrigger asChild>
					<Button
						type="button"
						variant="ghost"
						size="icon"
						aria-label={s.cancel}
						disabled={sending}
						onClick={cancel}
					>
						<X aria-hidden="true" />
					</Button>
				</TooltipTrigger>
				<TooltipContent>{s.cancel}</TooltipContent>
			</Tooltip>
		</div>
	);
}
