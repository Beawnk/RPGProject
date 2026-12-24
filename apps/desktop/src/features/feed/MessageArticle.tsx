import { cn } from "cn";
import type { ReactNode } from "react";
import { useHold } from "./useHold";

/**
 * The `article` around any message, in the story, in the Conversa and in a whisper. It knows when
 * a finger holds the message, and its actions show then (messageAction.ts). On touch, a message
 * with actions gives up the browser's text selection, which takes the same gesture, except while
 * its text is being edited.
 */
export function MessageArticle({
	className,
	children,
}: {
	className?: string;
	children: ReactNode;
}) {
	const { held, holdProps } = useHold<HTMLElement>();
	return (
		<article
			{...holdProps}
			data-held={held || undefined}
			className={cn(
				"pointer-coarse:has-data-message-action:not-has-[textarea]:select-none",
				className,
			)}
		>
			{children}
		</article>
	);
}
