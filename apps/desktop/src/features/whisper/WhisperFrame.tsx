import type { TableEvent } from "@rpg/core";
import { cn } from "cn";
import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { MessageArticle } from "@/features/feed/MessageArticle";
import { useAppSelector } from "@/store/hooks";
import { partsText, whisperSentence } from "./labels";
import { TextParts } from "./TextParts";
import { WhisperReply } from "./WhisperReply";

/**
 * D-03: the look of a whisper around any message, which keeps its own anatomy inside: a dashed
 * outline and a first line with the lock and who it is from and to (never the outline alone).
 * Screen readers get the same sentence at the start of the article. Only what the server sent to
 * this seat is ever drawn: there is no trace of a whisper between other people (D-04).
 * `relative` keeps the sr-only text inside the feed's scroll container.
 */
export function WhisperFrame({
	event,
	className,
	children,
}: {
	event: TableEvent;
	className?: string;
	children: ReactNode;
}) {
	const { seats, mySeatId } = useAppSelector((state) => state.table);
	const sentence = whisperSentence({ event, seats, mySeatId });
	return (
		<MessageArticle
			className={cn(
				"relative flex flex-col gap-1 rounded-lg border border-dashed border-whisper-border",
				className,
			)}
		>
			<span className="sr-only">{`${partsText(sentence)}.`}</span>
			<div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
				<p
					aria-hidden="true"
					className="flex min-w-0 items-start gap-1 wrap-anywhere text-muted-foreground"
				>
					<Lock className="mt-0.5 size-4 shrink-0" />
					<span className="min-w-0">
						<TextParts parts={sentence} />
					</span>
				</p>
				<WhisperReply event={event} />
			</div>
			{children}
		</MessageArticle>
	);
}
