import { currentExcerpt, type Quote } from "@rpg/core";
import { Reply } from "lucide-react";
import { seatNames } from "@/features/whisper/labels";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";

const s = strings.reply;

/**
 * FEED-11 (Phase 2.1 UI-SPEC "A resposta no feed e na Conversa"): what a message answers, in one
 * line between its header and its text: who wrote it, by the name of today, and what it says now
 * (core currentExcerpt). With no `reply` it draws nothing at all, so an answer to something this
 * seat never received looks like any other message, to a screen reader too. `relative` keeps the
 * sr-only text inside the feed's scroll container.
 */
export function Citation({ reply }: { reply: Quote | null }) {
	const excerpt = useAppSelector(({ table }) => reply && currentExcerpt(table.feed, reply));
	const { seats, mySeatId } = useAppSelector((state) => state.table);
	if (reply === null || excerpt === null) return null;
	const mine = reply.seatId === mySeatId;
	const [name] = seatNames([reply.seatId], seats);
	return (
		<div className="relative flex h-8 w-fit max-w-full items-center gap-1 rounded-md border border-frame bg-card px-2 text-sm">
			<span className="sr-only">
				{mine ? s.citationLabelMine(excerpt) : s.citationLabel(name!, excerpt)}
			</span>
			<Reply className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
			<span aria-hidden="true" className="min-w-0 truncate">
				<bdi className="font-semibold text-foreground">{mine ? s.citationMine : name}</bdi>
				<span className="ml-1 font-medium text-muted-foreground">{excerpt}</span>
			</span>
		</div>
	);
}
