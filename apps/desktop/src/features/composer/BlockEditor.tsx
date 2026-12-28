import { cn } from "cn";
import type { KeyboardEvent } from "react";
import { Textarea } from "@/components/ui/textarea";
import type { DraftBlock, PlayerBlockType } from "@/store/composerSlice";
import { strings } from "@/strings";
import { PLACEHOLDERS, PLAYER_TYPES } from "./blockTypes";
import { focusMark } from "./useDraftBlocks";

/** The type of one of a player's blocks: beside "Para:" with one block, above its box with more. */
export function BlockTypeLabel({ type }: { type: PlayerBlockType }) {
	const { icon: Icon, label, color } = PLAYER_TYPES[type];
	return (
		<p className={cn("flex items-center gap-1 text-sm font-semibold", color)}>
			<Icon className="size-4" aria-hidden="true" />
			{label}
		</p>
	);
}

const isPlayerType = (type: DraftBlock["type"]): type is PlayerBlockType =>
	type === "action" || type === "speech";

/**
 * One block of the composer: its type, when there is more than one, and its box. One block or many
 * draw the same tree, keyed by the local id, so the box in use is never recreated (focus, cursor
 * and the browser's own undo stay).
 */
export function BlockEditor({
	block,
	many,
	id,
	opening,
	sending,
	invalid,
	whispering,
	describedBy,
	onChange,
	onKeyDown,
}: {
	block: DraftBlock;
	/** Two or more blocks. */
	many: boolean;
	/** Only the last box has one, for who hands the focus to the composer. */
	id?: string;
	opening: boolean;
	sending: boolean;
	invalid: boolean;
	whispering: boolean;
	describedBy?: string;
	onChange: (text: string) => void;
	onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
}) {
	const placeholder = opening ? strings.composer.connecting : PLACEHOLDERS[block.type];
	return (
		<div className="flex shrink-0 flex-col gap-1">
			{many && isPlayerType(block.type) && <BlockTypeLabel type={block.type} />}
			<Textarea
				id={id}
				data-focus={focusMark({ id: block.id, part: "box" })}
				rows={1}
				value={block.text}
				onChange={(event) => onChange(event.target.value)}
				onKeyDown={onKeyDown}
				placeholder={placeholder}
				aria-label={placeholder}
				aria-describedby={describedBy}
				aria-invalid={invalid || undefined}
				readOnly={sending}
				disabled={opening}
				className={cn(
					"min-h-11 resize-none text-base leading-6 md:text-base",
					// One box grows to 12 lines and scrolls; with more, their area scrolls instead.
					!many && "max-h-[calc(12*1.5rem+1rem+2px)] overflow-y-auto",
					whispering && "border-dashed border-whisper-border",
				)}
			/>
		</div>
	);
}
