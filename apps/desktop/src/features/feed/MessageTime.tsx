import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatFullDateTime, formatTime } from "@/lib/format";

/**
 * UI-SPEC "Horário": "14:32" next to the name, the full date ("15 de dezembro de 2026, 14:32")
 * in the Tooltip on mouse hover. One mechanism only, so hovering shows one tip (review IN-53).
 * The time is intentionally not a Tab stop (author, 2026-12-17): keyboard users read the date
 * from the day divider, and screen readers read the full date from the sr-only text below,
 * while the short time is hidden from them so it is not read twice.
 * `relative` on the time keeps the absolutely positioned sr-only text inside the feed's scroll
 * container; without a positioned ancestor it escapes it and stretches the whole window.
 * Formatted in the device time zone from the server's createdAt.
 * The provider is local so a message renders on its own (tests, future previews).
 */
export function MessageTime({ createdAt }: { createdAt: number }) {
	const full = formatFullDateTime(createdAt);
	return (
		<TooltipProvider>
			<Tooltip>
				<TooltipTrigger asChild>
					<time
						dateTime={new Date(createdAt).toISOString()}
						className="relative text-sm text-muted-foreground"
					>
						<span aria-hidden="true">{formatTime(createdAt)}</span>
						<span className="sr-only">{full}</span>
					</time>
				</TooltipTrigger>
				<TooltipContent>{full}</TooltipContent>
			</Tooltip>
		</TooltipProvider>
	);
}
