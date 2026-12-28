import { cn } from "cn";
import { ArrowLeftRight, ArrowUp, X } from "lucide-react";
import type { KeyboardEvent, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { DraftBlock, PlayerBlockType } from "@/store/composerSlice";
import { strings } from "@/strings";
import { PLACEHOLDERS, PLAYER_TYPES } from "./blockTypes";
import { focusMark } from "./useDraftBlocks";

const s = strings.composer;

/** Where a block is among the others, from 1; missing with one block, whose place goes unsaid. */
export interface BlockPlace {
	n: number;
	total: number;
}

const isPlayerType = (type: DraftBlock["type"]): type is PlayerBlockType =>
	type === "action" || type === "speech";

/** A button of one block, with its Tooltip. */
function BlockButton({ tooltip, children }: { tooltip: string; children: ReactNode }) {
	return (
		<Tooltip disableHoverableContent>
			<TooltipTrigger
				asChild
				onFocus={(event) => {
					// Only the keyboard shows it by focus: the focus also comes here after a click.
					if (!event.currentTarget.matches(":focus-visible")) event.preventDefault();
				}}
			>
				{children}
			</TooltipTrigger>
			<TooltipContent>{tooltip}</TooltipContent>
		</Tooltip>
	);
}

/**
 * The type of one of a player's blocks, a button that swaps action and speech and keeps the text:
 * beside "Para:" with one block, above its box with more.
 */
export function BlockTypeButton({
	type,
	place,
	disabled,
	onSwap,
}: {
	type: PlayerBlockType;
	place?: BlockPlace;
	disabled: boolean;
	onSwap: () => void;
}) {
	const { icon: Icon, label, color } = PLAYER_TYPES[type];
	const other = PLAYER_TYPES[type === "action" ? "speech" : "action"].label;
	const name = place ? s.blockName(label, place.n, place.total) : label;
	return (
		<BlockButton tooltip={s.swapTooltip(other)}>
			<Button
				type="button"
				variant="ghost"
				className={cn("px-2 has-[>svg]:px-2", color)}
				aria-label={s.swapLabel(name, other)}
				disabled={disabled}
				onClick={onSwap}
			>
				<Icon aria-hidden="true" />
				{label}
				<ArrowLeftRight className="text-muted-foreground" aria-hidden="true" />
			</Button>
		</BlockButton>
	);
}

/**
 * One block of the composer: its header, when there is more than one, and its box. One block or
 * many draw the same tree, keyed by the local id, so the box in use is never recreated (focus,
 * cursor and the browser's own undo stay).
 */
export function BlockEditor({
	block,
	place,
	id,
	opening,
	sending,
	invalid,
	whispering,
	describedBy,
	ownsEscape,
	onChange,
	onKeyDown,
	onSwap,
	onMoveUp,
	onRemove,
}: {
	block: DraftBlock;
	/** Set with two or more blocks. */
	place?: BlockPlace;
	/** Only the last box has one, for who hands the focus to the composer. */
	id?: string;
	opening: boolean;
	sending: boolean;
	invalid: boolean;
	whispering: boolean;
	describedBy?: string;
	/** There is an answer for Esc to cancel, so what is around the composer leaves the key to it. */
	ownsEscape: boolean;
	onChange: (text: string) => void;
	onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
	onSwap: () => void;
	onMoveUp: () => void;
	/** `caretAtEnd` when Backspace asked for it. */
	onRemove: (caretAtEnd: boolean) => void;
}) {
	const placeholder = opening ? s.connecting : PLACEHOLDERS[block.type];
	const type = isPlayerType(block.type) ? block.type : null;
	const name = type && place && s.blockName(PLAYER_TYPES[type].label, place.n, place.total);
	const off = opening || sending;
	return (
		<div className="flex shrink-0 flex-col gap-1">
			{type && place && (
				<div className="flex items-center justify-between gap-2">
					<BlockTypeButton type={type} place={place} disabled={off} onSwap={onSwap} />
					<div className="flex items-center gap-2 text-muted-foreground">
						{place.n > 1 && (
							<BlockButton tooltip={s.moveUpTooltip}>
								<Button
									type="button"
									variant="ghost"
									size="icon"
									data-focus={focusMark({ id: block.id, part: "moveUp" })}
									aria-label={s.moveUpLabel(PLAYER_TYPES[type].label, place.n, place.total)}
									disabled={off}
									onClick={onMoveUp}
								>
									<ArrowUp aria-hidden="true" />
								</Button>
							</BlockButton>
						)}
						<BlockButton tooltip={s.removeTooltip}>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								aria-label={s.removeLabel(PLAYER_TYPES[type].label, place.n, place.total)}
								disabled={off}
								onClick={() => onRemove(false)}
							>
								<X aria-hidden="true" />
							</Button>
						</BlockButton>
					</div>
				</div>
			)}
			<Textarea
				id={id}
				data-focus={focusMark({ id: block.id, part: "box" })}
				rows={1}
				value={block.text}
				onChange={(event) => onChange(event.target.value)}
				onKeyDown={(event) => {
					// A key held down erases the text and stops there: only a new press removes the box.
					if (event.key === "Backspace" && block.text === "" && place && !off) {
						event.preventDefault();
						if (!event.repeat) onRemove(true);
						return;
					}
					onKeyDown(event);
				}}
				placeholder={placeholder}
				aria-label={name || placeholder}
				aria-describedby={describedBy}
				aria-invalid={invalid || undefined}
				data-owns-escape={ownsEscape || undefined}
				readOnly={sending}
				disabled={opening}
				className={cn(
					"min-h-11 resize-none text-base leading-6 md:text-base",
					// One box grows to 12 lines and scrolls; with more, their area scrolls instead.
					!place && "max-h-[calc(12*1.5rem+1rem+2px)] overflow-y-auto",
					whispering && "border-dashed border-whisper-border",
				)}
			/>
		</div>
	);
}
