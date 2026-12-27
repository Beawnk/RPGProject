import { cn } from "cn";
import { KeyRound, MoreHorizontal } from "lucide-react";
import { useRef, useState } from "react";
import { SeatAvatar } from "@/components/SeatAvatar";
import { SeatName } from "@/components/SeatName";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { RecoveryDialog } from "@/features/recovery/RecoveryDialog";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import type { ParticipantView } from "./order";

const s = strings.participants;

/**
 * One seat in the participants list (UI-SPEC "Participantes", D-15): 44px row, 32px avatar
 * with an 8px presence dot. Offline dims the avatar and the dot, but the name only changes to
 * the muted color (no opacity on text, so it keeps 4.5:1 contrast). `recoverAt` is the table's id
 * for whoever may give this seat back to its person (the GM, on a player's row): the row then ends
 * with the "⋯" of D3.
 */
export function ParticipantRow({
	participant,
	recoverAt = null,
}: {
	participant: ParticipantView;
	recoverAt?: string | null;
}) {
	const { displayName, role, online, isMe } = participant;
	return (
		<li
			className="relative flex h-11 items-center gap-2"
			data-online={online ? "true" : "false"}
			data-testid="participant-row"
		>
			<span className="relative shrink-0" aria-hidden="true">
				<SeatAvatar
					seatId={participant.id}
					name={displayName}
					className={cn(!online && "opacity-75")}
					data-testid="participant-avatar"
				/>
				<span
					data-testid="presence-dot"
					className={cn(
						"absolute right-0 bottom-0 size-2 rounded-full ring-2 ring-sidebar",
						online ? "bg-presence-online" : "border-2 border-muted-foreground bg-sidebar",
					)}
				/>
			</span>
			<span className="sr-only">
				{s.rowLabel(isMe ? `${displayName}${s.you}` : displayName, role, online)}
			</span>
			<span
				aria-hidden="true"
				className={cn(
					"flex min-w-0 flex-1 text-sm",
					online ? "text-foreground" : "text-muted-foreground",
				)}
				title={displayName}
			>
				<SeatName name={displayName} />
				{isMe && <span className="shrink-0 whitespace-pre text-muted-foreground">{s.you}</span>}
			</span>
			{recoverAt !== null && (
				<SeatOptions tableId={recoverAt} seatId={participant.id} name={displayName} />
			)}
		</li>
	);
}

/** The "⋯" of a player's row, for the GM: its one item opens D3 (UI-SPEC). */
function SeatOptions({ tableId, seatId, name }: { tableId: string; seatId: string; name: string }) {
	const triggerRef = useRef<HTMLButtonElement>(null);
	const [open, setOpen] = useState(false);
	/** Goes into the message the GM copies; the menu only exists with the table loaded. */
	const tableName = useAppSelector((state) => state.table.table?.name ?? "");
	return (
		<>
			<DropdownMenu>
				<Tooltip>
					<TooltipTrigger
						asChild
						onFocus={(event) => {
							// Only the keyboard shows it by focus: the menu gives the focus back after a click too.
							if (!event.currentTarget.matches(":focus-visible")) event.preventDefault();
						}}
					>
						<DropdownMenuTrigger asChild>
							<Button
								ref={triggerRef}
								variant="ghost"
								size="icon"
								className="size-11"
								aria-label={strings.recovery.optionsLabel(name)}
							>
								<MoreHorizontal aria-hidden="true" />
							</Button>
						</DropdownMenuTrigger>
					</TooltipTrigger>
					<TooltipContent>{strings.recovery.optionsTooltip}</TooltipContent>
				</Tooltip>
				<DropdownMenuContent align="end" className="w-64">
					<DropdownMenuItem className="h-11" onSelect={() => setOpen(true)}>
						<KeyRound aria-hidden="true" />
						{strings.recovery.open}
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			{/* Outside the menu, whose items unmount when it closes. */}
			<RecoveryDialog
				tableId={tableId}
				tableName={tableName}
				seatId={seatId}
				name={name}
				open={open}
				onOpenChange={setOpen}
				onClosed={() => triggerRef.current?.focus()}
			/>
		</>
	);
}
