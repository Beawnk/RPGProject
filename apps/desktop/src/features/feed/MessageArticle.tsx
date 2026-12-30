import type { CurrentEvent } from "@rpg/core";
import { cn } from "cn";
import { useState, type ReactNode } from "react";
import { MessageMenu } from "./MessageMenu";
import { useMessageOptions } from "./messageOptions";
import { useHold } from "./useHold";

/**
 * The `article` around any message, in the story, in the Conversa and in a whisper. A finger that
 * holds it opens the menu of its options (MessageMenu). On touch, a message with options gives up
 * the browser's text selection, which takes the same gesture, except while its text is being
 * edited; one with none keeps it. It takes the focus back when its menu or an edit opened from
 * there ends.
 */
export function MessageArticle({
	event,
	className,
	children,
}: {
	event: CurrentEvent;
	className?: string;
	children: ReactNode;
}) {
	const options = useMessageOptions(event);
	const [menuOpen, setMenuOpen] = useState(false);
	const { ref, ...hold } = useHold<HTMLElement>(
		options.length > 0 ? () => setMenuOpen(true) : null,
	);
	const look = cn(
		"pointer-coarse:has-data-message-action:not-has-[textarea]:select-none",
		className,
	);
	return (
		<>
			<article ref={ref} {...hold} tabIndex={-1} className={look}>
				{children}
			</article>
			{/* Beside the article, so nothing pressed in the menu counts as a press on the message. */}
			{menuOpen && (
				<MessageMenu
					event={event}
					options={options}
					messageRef={ref}
					preview={<article className={look}>{children}</article>}
					onClosed={() => setMenuOpen(false)}
				/>
			)}
		</>
	);
}
