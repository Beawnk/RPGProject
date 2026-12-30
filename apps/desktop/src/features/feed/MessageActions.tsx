import type { CurrentEvent } from "@rpg/core";
import { EditButton } from "@/features/edit/EditButton";
import { ReplyButton } from "@/features/reply/ReplyButton";
import { copyTextOf } from "./copyText";
import { CopyTextButton } from "./CopyTextButton";
import { useMessageOptions } from "./messageOptions";

/**
 * The options of one message (messageOptions) as buttons at the end of its header, for the mouse
 * and the keyboard. On touch they leave the screen (messageAction.ts), and `contents` leaves no box
 * behind to take a place or a line of the header, which contains their sr-only position.
 */
export function MessageActions({ event }: { event: CurrentEvent }) {
	const options = useMessageOptions(event);
	if (options.length === 0) return null;
	return (
		<div className="relative ml-auto flex items-center pointer-coarse:contents">
			{options.map((option) =>
				option === "reply" ? (
					<ReplyButton key={option} event={event} />
				) : option === "copy" ? (
					<CopyTextButton key={option} text={copyTextOf(event.blocks)} />
				) : (
					<EditButton key={option} event={event} />
				),
			)}
		</div>
	);
}
