import type { Channel, Role } from "@rpg/core";
import { cn } from "cn";
import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { PlayerBlockType } from "@/store/composerSlice";
import { strings } from "@/strings";
import { addableTypes, PLAYER_TYPES } from "./blockTypes";

const s = strings.composer;

/**
 * The "+" of the composer and its menu (Phase 2.1 UI-SPEC, 'O "+"'), opening upwards. Choosing an
 * item sends the focus to the new box, so only Esc and a click outside give it back to the "+".
 */
export function AddBlockMenu({
	role,
	channel,
	disabled,
	full,
	onAdd,
	onClosedAfterAdd,
}: {
	role: Role | undefined;
	channel: Channel;
	disabled: boolean;
	/** At the limit of blocks: still focusable, but its menu does not open. */
	full: boolean;
	onAdd: (type: PlayerBlockType) => void;
	/**
	 * The menu closed after an item was chosen: the new box can take the focus now. While it is
	 * open, its focus trap takes the focus back.
	 */
	onClosedAfterAdd: () => void;
}) {
	const [open, setOpen] = useState(false);
	const chosenRef = useRef(false);
	useEffect(() => {
		if (!open && chosenRef.current) onClosedAfterAdd();
	}, [open, onClosedAfterAdd]);
	const types = addableTypes(role, channel);
	if (types.length === 0) return null;
	return (
		<DropdownMenu
			open={open}
			onOpenChange={(next) => {
				if (next) chosenRef.current = false;
				setOpen(next && !full);
			}}
		>
			<Tooltip disableHoverableContent>
				<TooltipTrigger
					asChild
					onFocus={(event) => {
						// Only the keyboard shows it by focus: the menu gives the focus back after a click too.
						if (!event.currentTarget.matches(":focus-visible")) event.preventDefault();
					}}
				>
					<DropdownMenuTrigger asChild>
						<Button
							type="button"
							variant="outline"
							size="icon"
							// The outline variant paints its icon; here it takes the color of the action.
							className={cn(
								"[&>svg:first-of-type]:text-feed-action",
								full && "cursor-not-allowed opacity-50",
							)}
							aria-label={s.addLabel}
							// aria-disabled, not disabled: it stays focusable, and the line of hints says why.
							aria-disabled={full || undefined}
							disabled={disabled}
						>
							<Plus aria-hidden="true" />
						</Button>
					</DropdownMenuTrigger>
				</TooltipTrigger>
				<TooltipContent>{s.addLabel}</TooltipContent>
			</Tooltip>
			<DropdownMenuContent
				side="top"
				align="start"
				className="w-40"
				// Esc and a click outside give the focus back to the "+"; a chosen item does not.
				onCloseAutoFocus={(event) => {
					if (chosenRef.current) event.preventDefault();
				}}
			>
				{types.map((type) => {
					const { icon: Icon, label } = PLAYER_TYPES[type];
					return (
						<DropdownMenuItem
							key={type}
							className="h-11 font-medium text-foreground"
							onSelect={() => {
								chosenRef.current = true;
								onAdd(type);
							}}
						>
							<Icon aria-hidden="true" />
							{label}
						</DropdownMenuItem>
					);
				})}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
