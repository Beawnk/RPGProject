import type { CurrentEvent } from "@rpg/core";
import { cn } from "cn";
import { EditButton } from "@/features/edit/EditButton";
import { ReplyButton } from "@/features/reply/ReplyButton";
import { copyTextOf } from "./copyText";
import { CopyTextButton } from "./CopyTextButton";
import { useMessageOptions } from "./messageOptions";

/**
 * The options of one message (messageOptions) as buttons at the end of its header, for the mouse
 * and the keyboard. On touch they leave the screen (messageAction.ts), and `contents` leaves no box
 * behind to take a place or a line of the header, which contains their sr-only position.
 * With a mouse in a narrow window they take no place either: kept beside the name they fell to a
 * line of their own, empty until the hover. They float above the end of the header.
 */
export function MessageActions({ event }: { event: CurrentEvent }) {
	const options = useMessageOptions(event);
	if (options.length === 0) return null;
	return (
		<div
			className={cn(
				"relative ml-auto flex items-center pointer-coarse:contents",
				"pointer-fine:max-sm:pointer-events-none pointer-fine:max-sm:absolute pointer-fine:max-sm:right-0 pointer-fine:max-sm:bottom-full pointer-fine:max-sm:*:my-0",
				"pointer-fine:max-sm:rounded-md pointer-fine:max-sm:in-[article:hover]:bg-popover pointer-fine:max-sm:has-[:focus-visible]:bg-popover",
			)}
		>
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
