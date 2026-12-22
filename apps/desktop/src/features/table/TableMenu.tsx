import { can, openChapterOf } from "@rpg/core";
import { BookCheck, MoreHorizontal, UserPlus } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CloseChapterDialog } from "@/features/chapters/CloseChapterDialog";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";

/**
 * M1, the "⋯" menu of the table (Phase 2 UI-SPEC, D-16): "Convidar" and, with a session open,
 * "Encerrar Sessão {n}". Every item is the GM's in this phase, so nobody else gets the button: an
 * empty menu would be a control with no use. The server checks both commands again (D-19).
 */
export function TableMenu({
	tableId,
	onInvite,
}: {
	tableId: string;
	/** Opens D1 (owned by the table screen). */
	onInvite: () => void;
}) {
	const { seats, mySeatId, feed } = useAppSelector((state) => state.table);
	const triggerRef = useRef<HTMLButtonElement>(null);
	/**
	 * The session the confirmation is about, chosen when it opens. It stays while the dialog fades
	 * out, when that session is no longer the open one.
	 */
	const [closing, setClosing] = useState({ number: 0, open: false });

	const mySeat = seats.find((seat) => seat.id === mySeatId);
	const canInvite = mySeat !== undefined && can(mySeat, "invite:manage");
	const canManageChapters = mySeat !== undefined && can(mySeat, "chapter:manage");
	if (!canInvite && !canManageChapters) return null;
	const open = canManageChapters ? openChapterOf(feed.chapters) : null;

	return (
		<>
			<DropdownMenu>
				<Tooltip>
					<TooltipTrigger asChild>
						<DropdownMenuTrigger asChild>
							<Button
								ref={triggerRef}
								variant="ghost"
								size="icon"
								className="size-11"
								aria-label={strings.table.menuLabel}
							>
								<MoreHorizontal aria-hidden="true" />
							</Button>
						</DropdownMenuTrigger>
					</TooltipTrigger>
					<TooltipContent>{strings.table.menuTooltip}</TooltipContent>
				</Tooltip>
				<DropdownMenuContent align="end" className="w-60">
					{canInvite && (
						<DropdownMenuItem className="h-11" onSelect={onInvite}>
							<UserPlus aria-hidden="true" />
							{strings.invite.open}
						</DropdownMenuItem>
					)}
					{open && (
						<>
							{canInvite && <DropdownMenuSeparator />}
							<DropdownMenuItem
								className="h-11"
								variant="destructive"
								onSelect={() => setClosing({ number: open.number, open: true })}
							>
								<BookCheck aria-hidden="true" />
								{strings.chapters.close(open.number)}
							</DropdownMenuItem>
						</>
					)}
				</DropdownMenuContent>
			</DropdownMenu>
			{/* Outside the menu, whose items unmount when it closes. */}
			<CloseChapterDialog
				tableId={tableId}
				number={closing.number}
				open={closing.open}
				onOpenChange={(isOpen) => setClosing((current) => ({ ...current, open: isOpen }))}
				onClosed={() => triggerRef.current?.focus()}
			/>
		</>
	);
}
