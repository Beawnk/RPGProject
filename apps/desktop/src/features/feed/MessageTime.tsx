import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatFullDateTime, formatTime } from "@/lib/format";

/**
 * UI-SPEC "Horário": "14:32" next to the name, the full date ("15 de dezembro de 2026, 14:32")
 * in the tooltip and the title. Formatted in the device time zone from the server's createdAt.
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
						title={full}
						className="text-sm text-muted-foreground"
					>
						{formatTime(createdAt)}
					</time>
				</TooltipTrigger>
				<TooltipContent>{full}</TooltipContent>
			</Tooltip>
		</TooltipProvider>
	);
}
