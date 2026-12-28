import { TriangleAlert } from "lucide-react";
import { seatNames, type Destination } from "@/features/whisper/labels";
import { TextParts } from "@/features/whisper/TextParts";
import { nameListParts } from "@/lib/format";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";

const s = strings.reply;

/**
 * Phase 2.1 UI-SPEC "Aviso de destino" (author E): right below the line of the whisper, who will
 * read what was already written because of the whisper being answered. `warned` comes from the draft
 * (replyDraft.ts newReaders); whoever left the table since is not named. It never blocks the send.
 */
export function ReplyWarning({
	warned,
	destination,
}: {
	warned: readonly string[];
	destination: Destination;
}) {
	const seats = useAppSelector((state) => state.table.seats);
	const to = destination.kind === "whisper" ? destination.to : [];
	const names = seatNames(
		warned.filter((id) => to.includes(id)),
		seats,
	);
	if (names.length === 0) return null;
	return (
		<p role="status" className="flex items-start gap-1 text-sm font-medium text-warning-foreground">
			<TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span className="min-w-0 wrap-anywhere">
				<TextParts parts={[s.newReaders, ...nameListParts(names), s.willReceive(names.length)]} />
			</span>
		</p>
	);
}
