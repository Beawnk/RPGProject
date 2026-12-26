import { can, openChapterOf } from "@rpg/core";
import { BookCheck, UserPlus } from "lucide-react";
import { useRef, useState } from "react";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { CloseChapterDialog } from "@/features/chapters/CloseChapterDialog";
import { AppMenu } from "@/features/menu/AppMenu";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";

/**
 * M1, the "⋯" menu of the table (Phase 2 UI-SPEC, D-16): "Convidar" and, with a session open,
 * "Encerrar Sessão {n}", both the GM's only. Everybody gets the menu, because AppMenu adds
 * "Enfeites" (Phase 2.2 D-04), and nothing else while the person's seat is unknown. The server
 * checks both commands again (D-19).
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
	const open = canManageChapters ? openChapterOf(feed.chapters) : null;

	const items = (
		<>
			{canInvite && (
				<DropdownMenuItem className="h-11" onSelect={onInvite}>
					<UserPlus aria-hidden="true" />
					{strings.invite.open}
				</DropdownMenuItem>
			)}
			{canInvite && open && <DropdownMenuSeparator />}
			{open && (
				<DropdownMenuItem
					className="h-11"
					variant="destructive"
					onSelect={() => setClosing({ number: open.number, open: true })}
				>
					<BookCheck aria-hidden="true" />
					{strings.chapters.close(open.number)}
				</DropdownMenuItem>
			)}
		</>
	);

	return (
		<>
			<AppMenu triggerRef={triggerRef}>{canInvite || open ? items : undefined}</AppMenu>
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
