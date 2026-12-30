import { channelOf, type CurrentEvent } from "@rpg/core";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { HeaderDot } from "@/features/feed/MessageHeader";
import { useIsPreview } from "@/features/feed/messagePreview";
import { useMessageTurn } from "@/features/feed/messageTurn";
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
	const preview = useIsPreview();
	const inTurn = useMessageTurn("edited");
	const { seq, editedAt, latestEditSeq } = event;
	if (editedAt === null || latestEditSeq === null) return null;
	const mark = (
		<Button
			type="button"
			id={preview ? undefined : editedMarkId(seq)}
			variant="link"
			aria-label={s.markLabel}
			className="h-auto p-0 font-normal text-muted-foreground focus-visible:underline"
			{...inTurn}
			onClick={() => setOpen(true)}
		>
			{s.mark}
		</Button>
	);
	// In the copy of a held message it is only drawn: no id, no tooltip, no dialog.
	if (preview) {
		return (
			<>
				<HeaderDot />
				{mark}
			</>
		);
	}
	return (
		<>
			<HeaderDot />
			<TooltipProvider>
				<Tooltip>
					<TooltipTrigger asChild>{mark}</TooltipTrigger>
					<TooltipContent>{s.markTooltip(formatFullDateTime(editedAt))}</TooltipContent>
				</Tooltip>
			</TooltipProvider>
			{tableId !== null && (
				<VersionsDialog
					tableId={tableId}
					seq={seq}
					channel={channelOf(event)}
					latestEditSeq={latestEditSeq}
					open={open}
					onOpenChange={setOpen}
				/>
			)}
		</>
	);
}
