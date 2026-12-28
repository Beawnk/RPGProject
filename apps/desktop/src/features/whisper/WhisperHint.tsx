import { Lock } from "lucide-react";
import { useAppSelector } from "@/store/hooks";
import { replyHint, whisperHint, type Destination } from "./labels";
import { TextParts } from "./TextParts";

/**
 * The line above the box of a whisper: who will read it. A player always sees here that the GM
 * reads it too (D-01). `locked` while the message answers a whisper: the line also says why "Para:"
 * does not open, which a finger never reads in a Tooltip. `id` ties it to the box (aria-describedby).
 */
export function WhisperHint({
	id,
	destination,
	locked,
}: {
	id: string;
	destination: Destination;
	locked: boolean;
}) {
	const { seats, mySeatId } = useAppSelector((state) => state.table);
	if (destination.kind !== "whisper") return null;
	return (
		<p id={id} className="flex items-start gap-1 text-sm text-muted-foreground">
			<Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span className="min-w-0 wrap-anywhere">
				{locked ? (
					<TextParts parts={replyHint(destination.to, seats, mySeatId)} />
				) : (
					whisperHint(destination.to, seats, mySeatId)
				)}
			</span>
		</p>
	);
}
