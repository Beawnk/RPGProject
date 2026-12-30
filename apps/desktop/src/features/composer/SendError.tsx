import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { strings } from "@/strings";

/**
 * A send that failed, or a jump to a quoted message: one short sentence and "Tentar novamente" beside
 * it, or below it when the two do not fit. The text is still in sight, so nothing is said about it
 * (D-22). Only the sentence is announced.
 */
export function SendError({
	error,
	disabled,
	onRetry,
	retryProps,
}: {
	error: string;
	disabled?: boolean;
	onRetry: () => void;
	/** More for the button: in a message, its place in the Tab order (useMessageTurn). */
	retryProps?: ComponentProps<typeof Button>;
}) {
	return (
		<div className="flex flex-wrap items-center gap-2 text-sm">
			<p role="alert" className="font-medium text-destructive">
				{error}
			</p>
			<Button
				{...retryProps}
				type="button"
				variant="link"
				className="h-auto p-0"
				disabled={disabled}
				onClick={onRetry}
			>
				{strings.composer.retry}
			</Button>
		</div>
	);
}
