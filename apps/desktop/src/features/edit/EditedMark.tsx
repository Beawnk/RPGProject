import type { CurrentEvent } from "@rpg/core";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { HeaderDot } from "@/features/feed/MessageHeader";
import { formatFullDateTime } from "@/lib/format";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { editedMarkId } from "./editing";
import { VersionsDialog } from "./VersionsDialog";

const s = strings.edit;

/**
 * FEED-05, Phase 2 D-10: "· editada" after the time, for everybody who received the message, so no
 * text ever changes in silence. It opens the earlier versions (D6), with the session open or
 * closed. The provider is local, like the one of MessageTime.
 */
export function EditedMark({ event }: { event: CurrentEvent }) {
	const tableId = useAppSelector((state) => state.table.tableId);
	const [open, setOpen] = useState(false);
	const { seq, type, editedAt, latestEditSeq } = event;
	if (editedAt === null || latestEditSeq === null) return null;
	return (
		<>
			<HeaderDot />
			<TooltipProvider>
				<Tooltip>
					<TooltipTrigger asChild>
						<Button
							type="button"
							id={editedMarkId(seq)}
							variant="link"
							aria-label={s.markLabel}
							className="h-auto p-0 font-normal text-muted-foreground focus-visible:underline"
							onClick={() => setOpen(true)}
						>
							{s.mark}
						</Button>
					</TooltipTrigger>
					<TooltipContent>{s.markTooltip(formatFullDateTime(editedAt))}</TooltipContent>
				</Tooltip>
			</TooltipProvider>
			{tableId !== null && (
				<VersionsDialog
					tableId={tableId}
					seq={seq}
					channel={type === "ooc" ? "conversation" : "story"}
					latestEditSeq={latestEditSeq}
					open={open}
					onOpenChange={setOpen}
				/>
			)}
		</>
	);
}
