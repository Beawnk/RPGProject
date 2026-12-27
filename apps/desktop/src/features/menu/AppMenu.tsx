import { cn } from "cn";
import { Moon, MoreHorizontal } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { ornamentsChosen } from "@/store/preferencesSlice";
import { strings } from "@/strings";

/**
 * The "⋯" in the right corner of every screen (Phase 2.2 D-04). "Enfeites" is always the last
 * item: the options of the app come after the ones of the screen. Each screen draws its own menu,
 * because some have a header to put it in and some do not.
 */
export function AppMenu({
	children,
	triggerRef,
	className,
}: {
	/** The items of the screen; undefined when there is none, so no separator is drawn. */
	children?: ReactNode;
	/** Reaches the button, for a dialog opened from here to give the focus back. */
	triggerRef?: Ref<HTMLButtonElement>;
	className?: string;
}) {
	const dispatch = useAppDispatch();
	const ornaments = useAppSelector((state) => state.preferences.ornaments);

	return (
		<TooltipProvider>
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
								className={cn("size-11", className)}
								aria-label={strings.menu.label}
							>
								<MoreHorizontal aria-hidden="true" />
							</Button>
						</DropdownMenuTrigger>
					</TooltipTrigger>
					<TooltipContent>{strings.menu.label}</TooltipContent>
				</Tooltip>
				<DropdownMenuContent align="end" className="w-60">
					{children}
					{children !== undefined && <DropdownMenuSeparator />}
					<DropdownMenuCheckboxItem
						className="h-11"
						checked={ornaments}
						onCheckedChange={(on) => dispatch(ornamentsChosen(on))}
						// D-05: the menu stays open, to see the mark and the sky change and to undo it.
						onSelect={(event) => event.preventDefault()}
					>
						<Moon aria-hidden="true" />
						{strings.menu.ornaments}
					</DropdownMenuCheckboxItem>
				</DropdownMenuContent>
			</DropdownMenu>
		</TooltipProvider>
	);
}
