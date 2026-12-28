import type { Channel } from "@rpg/core";
import { cn } from "cn";
import { Check, ChevronDown, Eye, Lock, Users, X } from "lucide-react";
import { useRef } from "react";
import { SeatName } from "@/components/SeatName";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatNameList } from "@/lib/format";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { recipientButtonLabel, recipientOptions, seatNames } from "./labels";
import { TextParts } from "./TextParts";
import { useRecipients } from "./useRecipients";

const s = strings.whisper;

/**
 * FEED-04, UI-SPEC "Para:": who receives the message, the same control in the story and in the
 * Conversa (D-07). A whisper is a destination, not a type (D-03). Choices apply at once, and
 * only a person's click on "Todos", on the X or on the last ticked name goes back to the table.
 * While the message answers a whisper it only says who is in it (Phase 2.1 D-10).
 */
export function RecipientPicker({
	tableId,
	channel,
	disabled = false,
}: {
	tableId: string;
	channel: Channel;
	/** While a message is being sent its destination does not change. */
	disabled?: boolean;
}) {
	const { seats, mySeatId } = useAppSelector((state) => state.table);
	const { destination, locked, choose } = useRecipients(tableId, channel);
	const buttonRef = useRef<HTMLButtonElement>(null);

	const options = recipientOptions(seats, mySeatId);
	const isGm = seats.find((seat) => seat.id === mySeatId)?.role === "gm";
	const to = destination.kind === "whisper" ? destination.to : [];
	const everyone = destination.kind === "table";
	const blocked = destination.kind === "blocked";
	const names = seatNames(to, seats);
	const label = blocked
		? { who: [s.toPrefix, s.chooseSomeone], more: "" }
		: recipientButtonLabel(names);
	const fullLabel = (locked ? s.lockedLabel : s.buttonLabel)(
		blocked ? s.chooseSomeone : everyone ? s.everyone : formatNameList(names),
	);
	const Icon = everyone ? Users : Lock;

	const face = (
		<>
			<Icon aria-hidden="true" />
			{/* A long name is cut here; the Tooltip and the accessible name list everybody. */}
			<span className="flex min-w-0 whitespace-pre">
				<span className="truncate">
					<TextParts parts={label.who} />
				</span>
				<span className="shrink-0">{label.more}</span>
			</span>
			{!locked && <ChevronDown aria-hidden="true" />}
		</>
	);

	if (locked) {
		return (
			<div className="flex max-w-full min-w-0 items-center">
				<Tooltip>
					<TooltipTrigger asChild>
						{/* aria-disabled, not disabled: whoever uses the keyboard reads the names and why. */}
						<Button
							type="button"
							variant="secondary"
							className={cn(
								"min-w-0 shrink cursor-default hover:bg-card",
								blocked && "border border-destructive",
							)}
							aria-label={fullLabel}
							aria-disabled="true"
						>
							{face}
						</Button>
					</TooltipTrigger>
					<TooltipContent>{fullLabel}</TooltipContent>
				</Tooltip>
			</div>
		);
	}

	if (options.length === 0 && everyone) {
		return (
			<Tooltip>
				<TooltipTrigger asChild>
					{/* aria-disabled, not disabled: the Tooltip has to say why, to the keyboard too. */}
					<Button
						type="button"
						variant="outline"
						className="cursor-not-allowed opacity-50"
						aria-label={fullLabel}
						aria-disabled="true"
					>
						{face}
					</Button>
				</TooltipTrigger>
				<TooltipContent>{s.nobody}</TooltipContent>
			</Tooltip>
		);
	}

	function toggle(id: string, checked: boolean) {
		choose(checked ? [...to, id] : to.filter((other) => other !== id));
	}

	// 8px between "Para:" and its X, so what each takes from a finger never crosses.
	return (
		<div className="flex max-w-full min-w-0 items-center gap-2">
			<Popover>
				<Tooltip>
					<TooltipTrigger asChild>
						<PopoverTrigger asChild>
							<Button
								ref={buttonRef}
								type="button"
								variant={everyone ? "outline" : "secondary"}
								className={cn("min-w-0 shrink", blocked && "border border-destructive")}
								aria-label={fullLabel}
								disabled={disabled}
							>
								{face}
							</Button>
						</PopoverTrigger>
					</TooltipTrigger>
					<TooltipContent>{fullLabel}</TooltipContent>
				</Tooltip>
				<PopoverContent align="start" aria-label={s.question}>
					<fieldset className="flex min-w-0 flex-col gap-2">
						<legend className="mb-2 text-sm font-semibold">{s.question}</legend>
						<Button
							type="button"
							variant="ghost"
							className="h-11 justify-start px-2"
							aria-pressed={everyone}
							onClick={() => choose([])}
						>
							<Users aria-hidden="true" />
							<span className="flex-1 text-left">{s.everyone}</span>
							{everyone && <Check aria-hidden="true" />}
						</Button>
						<Separator />
						<p className="text-sm font-semibold text-muted-foreground">{s.onlyFor}</p>
						<div className="max-h-80 overflow-y-auto">
							{options.map((seat) => (
								<Label key={seat.id} className="h-11 px-2 leading-5 font-normal">
									<Checkbox
										checked={to.includes(seat.id)}
										onCheckedChange={(checked) => toggle(seat.id, checked === true)}
									/>
									<SeatName name={seat.displayName} title={seat.displayName} className="flex-1" />
									{/* The space keeps "Bea" and "Mestre" two words for screen readers. */ " "}
									{seat.role === "gm" && <Badge variant="secondary">{s.gmBadge}</Badge>}
								</Label>
							))}
						</div>
						{!isGm && (
							<p className="flex items-start gap-2 text-sm text-muted-foreground">
								<Eye className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
								{s.gmSeesAll}
							</p>
						)}
					</fieldset>
				</PopoverContent>
			</Popover>
			{!everyone && (
				<Tooltip>
					<TooltipTrigger asChild>
						<Button
							type="button"
							variant="ghost"
							size="icon"
							aria-label={s.backToEveryone}
							disabled={disabled}
							onClick={() => {
								choose([]);
								// This button goes away with the whisper; the focus stays in the control.
								buttonRef.current?.focus();
							}}
						>
							<X aria-hidden="true" />
						</Button>
					</TooltipTrigger>
					<TooltipContent>{s.backToEveryone}</TooltipContent>
				</Tooltip>
			)}
		</div>
	);
}
