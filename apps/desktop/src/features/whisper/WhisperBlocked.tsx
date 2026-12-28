import { nameListParts } from "@/lib/format";
import { strings } from "@/strings";
import type { Destination } from "./labels";
import { TextParts } from "./TextParts";

const s = strings.whisper;

/**
 * D-23: below the box while everybody chosen is out of the table. The whisper never turns into a
 * public message by itself, so the person reads who left and what to do: choose again, or, in the
 * answer to a whisper (`locked`), cancel it. `id` ties it to the box.
 */
export function WhisperBlocked({
	id,
	destination,
	locked,
}: {
	id: string;
	destination: Destination;
	locked: boolean;
}) {
	if (destination.kind !== "blocked") return null;
	const { missing } = destination;
	const rest = (locked ? s.goneInReply : s.gone)(missing.length);
	return (
		<p id={id} role="alert" className="text-sm wrap-anywhere text-destructive">
			<TextParts parts={[...nameListParts(missing), rest]} />
		</p>
	);
}
