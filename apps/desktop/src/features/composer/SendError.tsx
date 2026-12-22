import { Button } from "@/components/ui/button";
import { strings } from "@/strings";

/** A send that failed: the text is still in the box and "Tentar de novo" sends it again. */
export function SendError({
	error,
	disabled,
	onRetry,
}: {
	error: string;
	disabled: boolean;
	onRetry: () => void;
}) {
	return (
		<div className="flex flex-wrap items-center gap-2 text-sm">
			<p role="alert" className="text-destructive">
				{error}
			</p>
			<Button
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
