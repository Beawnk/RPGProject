import { Lock } from "lucide-react";
import { useAppSelector } from "@/store/hooks";
import { whisperHint, type Destination } from "./labels";

/**
 * The line above the box of a whisper: who will read it. A player always sees here that the GM
 * reads it too (D-01). `id` ties it to the box (aria-describedby).
 */
export function WhisperHint({ id, destination }: { id: string; destination: Destination }) {
	const { seats, mySeatId } = useAppSelector((state) => state.table);
	if (destination.kind !== "whisper") return null;
	return (
		<p id={id} className="flex items-start gap-1 text-sm text-muted-foreground">
			<Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			{whisperHint(destination.to, seats, mySeatId)}
		</p>
	);
}
