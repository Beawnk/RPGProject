import { formatNameList } from "@/lib/format";
import { strings } from "@/strings";
import type { Destination } from "./labels";

/**
 * D-23: below the box while everybody chosen is out of the table. The whisper never turns into a
 * public message by itself, so the person reads who left and what to do. `id` ties it to the box.
 */
export function WhisperBlocked({ id, destination }: { id: string; destination: Destination }) {
	if (destination.kind !== "blocked") return null;
	const { missing } = destination;
	return (
		<p id={id} role="alert" className="text-sm wrap-anywhere text-destructive">
			{strings.whisper.gone(formatNameList(missing), missing.length)}
		</p>
	);
}
