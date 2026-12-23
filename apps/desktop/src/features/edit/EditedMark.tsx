import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { HeaderDot } from "@/features/feed/MessageHeader";
import { formatFullDateTime } from "@/lib/format";
import { strings } from "@/strings";

const s = strings.edit;

/**
 * FEED-05, Phase 2 D-10: "· editada" after the time, for everybody who received the message, so no
 * text ever changes in silence. A button because plan 02-11 opens the earlier versions from it;
 * until then a click does nothing. The provider is local, like the one of MessageTime.
 */
export function EditedMark({ editedAt }: { editedAt: number | null }) {
	if (editedAt === null) return null;
	return (
		<>
			<HeaderDot />
			<TooltipProvider>
				<Tooltip>
					<TooltipTrigger asChild>
						<Button
							type="button"
							variant="link"
							aria-label={s.markLabel}
							className="h-auto p-0 font-normal text-muted-foreground focus-visible:underline"
						>
							{s.mark}
						</Button>
					</TooltipTrigger>
					<TooltipContent>{s.markTooltip(formatFullDateTime(editedAt))}</TooltipContent>
				</Tooltip>
			</TooltipProvider>
		</>
	);
}
