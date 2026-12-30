import { cn } from "cn";
import { ScrollText } from "lucide-react";
import { useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { ReplyBand } from "@/features/reply/ReplyBand";
import { ReplyWarning } from "@/features/reply/ReplyWarning";
import { RecipientPicker } from "@/features/whisper/RecipientPicker";
import { WhisperHint } from "@/features/whisper/WhisperHint";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { AddBlockMenu } from "./AddBlockMenu";
import { BlockEditor, BlockTypeButton } from "./BlockEditor";
import { openingType, PLAYER_TYPES } from "./blockTypes";
import { isEmptyBlock } from "./draftBlocks";
import { ComposerNotice } from "./ComposerNotice";
import { STORY_COMPOSER_ID } from "./ids";
import { MessageCounter } from "./MessageCounter";
import { SendButton } from "./SendButton";
import { useMessageSender } from "./useMessageSender";

const s = strings.composer;

/**
 * The composer at the bottom of S5 (UI-SPEC "Compositor"; Phase 2.1 "Compositor da história"). The
 * GM narrates (D-09) in one block; a player writes actions and speeches, as many blocks as the
 * message needs (FEED-10), and both choose who receives it (FEED-04) and may be answering a message
 * (FEED-11). Draft, counter, send and retry come from useMessageSender.
 */
export function Composer({ tableId }: { tableId: string }) {
	const myRole = useAppSelector((state) => {
		const { seats, mySeatId } = state.table;
		return seats.find((seat) => seat.id === mySeatId)?.role;
	});
	const isGm = myRole === "gm";
	const lastFirstType = useAppSelector((state) => state.composer.firstTypeByTable[tableId]);

	const type = openingType(myRole, "story", lastFirstType);
	const formRef = useRef<HTMLFormElement>(null);
	const sender = useMessageSender({ tableId, channel: "story", type, formRef });
	const { draft, sendState, canSend, send, counter, connected, opening } = sender;
	const { onKeyDown, destination } = sender;
	const { blocks } = draft;
	const many = blocks.length > 1;
	/** A player's only block: its type and helper share the line of the destination. */
	const first = blocks[0]!;
	const only =
		myRole === "player" && !many && (first.type === "action" || first.type === "speech")
			? first.type
			: null;
	const whispering = destination.kind !== "table";
	// The hint above the box and the "left the table" sentence below it never show together.
	const destinationId = useId();
	const sending = sendState === "sending";
	const { removed } = draft;
	const removedType = removed?.block.type;

	return (
		<form
			ref={formRef}
			// `relative` keeps the sr-only line inside the composer.
			className="relative flex flex-col gap-2"
			onSubmit={(event) => {
				event.preventDefault();
				void send();
			}}
		>
			{myRole !== undefined && <ReplyBand tableId={tableId} channel="story" />}
			{myRole !== undefined && (
				<div className="flex flex-wrap items-center gap-2">
					{isGm ? (
						<p className="flex items-center gap-1 text-sm font-semibold text-feed-narration">
							<ScrollText className="size-4" aria-hidden="true" />
							{s.gmLabel}
						</p>
					) : (
						only && (
							<BlockTypeButton
								type={only}
								disabled={opening || sending}
								onSwap={() => draft.swap(first.id)}
							/>
						)
					)}
					<RecipientPicker tableId={tableId} channel="story" disabled={sending} />
					{isGm && <p className="text-sm text-muted-foreground">{s.gmHelper}</p>}
					{/* On a narrow screen the sentence about the "+" goes below the actions. */}
					{only && (
						<p className="text-sm text-muted-foreground max-sm:hidden">
							{only === "speech" ? s.speechAddHelper : s.addHelper}
						</p>
					)}
				</div>
			)}

			<WhisperHint id={destinationId} destination={destination} locked={sender.locked} />
			<ReplyWarning warned={sender.warned} destination={destination} />

			{/*
			 * The same element with one block or many, so the box in use is never recreated, but for
			 * `boxEpoch`: an answer that changes who receives an empty message (composerSlice).
			 */}
			<div
				role={many ? "group" : undefined}
				aria-label={many ? s.blocksGroup : undefined}
				className={cn(
					"flex flex-col gap-2",
					// Only this area scrolls, so the feed stays in sight. The padding keeps the focus
					// outline of a box from being cut, and holds the 4px an icon button takes around
					// itself from a finger, which would otherwise scroll the area sideways.
					many && "-m-1 max-h-[min(384px,50dvh)] overflow-y-auto p-1",
				)}
			>
				{blocks.map((block, index) => (
					<BlockEditor
						key={`${draft.draft.boxEpoch}:${block.id}`}
						block={block}
						place={many ? { n: index + 1, total: blocks.length } : undefined}
						id={index === blocks.length - 1 ? STORY_COMPOSER_ID : undefined}
						opening={opening}
						sending={sending}
						// The excess is of the message: every box with text shows it.
						invalid={counter.over && !isEmptyBlock(block)}
						whispering={whispering}
						describedBy={whispering ? destinationId : undefined}
						ownsEscape={sender.answering}
						onChange={(text) => draft.setText(block.id, text)}
						onKeyDown={onKeyDown}
						onSwap={() => draft.swap(block.id)}
						onMoveUp={() => draft.moveUp(block.id)}
						onRemove={(caretAtEnd) => draft.remove(block.id, caretAtEnd)}
					/>
				))}
			</div>

			{(removedType === "action" || removedType === "speech") && (
				<div className="flex items-center gap-2 text-sm">
					<p className="text-muted-foreground">{s.removed(PLAYER_TYPES[removedType].label)}</p>
					<Button
						type="button"
						variant="link"
						className="h-auto min-h-6 p-0"
						aria-label={s.undoLabel}
						disabled={sending}
						onClick={draft.undo}
					>
						{s.undo}
					</Button>
				</div>
			)}
			<p className="sr-only" aria-live="polite">
				{draft.announcement}
			</p>

			{/*
			 * One order in the DOM for both widths: "+", counter, "Enviar", notices, hints. From 640px
			 * on, CSS order takes the hint up into the line of the actions.
			 */}
			<div className="flex flex-wrap items-center gap-2">
				<div className="empty:hidden sm:order-1">
					<AddBlockMenu
						role={myRole}
						channel="story"
						disabled={opening || sending}
						full={!draft.canAdd}
						onAdd={draft.add}
						onClosedAfterAdd={draft.applyFocus}
					/>
				</div>
				<div className="ml-auto flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2 sm:order-3 sm:flex-none">
					{/* Above the limit it is longer: a line of its own on a narrow screen. */}
					<MessageCounter
						counter={counter}
						className={counter.over ? "max-sm:order-1 max-sm:basis-full" : undefined}
					/>
					<SendButton
						label={whispering ? strings.whisper.sendLabel : s.sendLabel}
						sending={sending}
						disabled={!canSend}
					/>
				</div>
				<div className="flex basis-full flex-col gap-2 empty:hidden sm:order-4">
					{myRole !== undefined && <ComposerNotice id={destinationId} sender={sender} />}
				</div>
				<div className="flex min-w-0 basis-full flex-col text-sm text-muted-foreground sm:order-2 sm:flex-1">
					{only && <p className="sm:hidden">{s.addHelper}</p>}
					<p>
						{!draft.canAdd ? (
							s.blockLimit
						) : !connected ? (
							s.offlineHint
						) : (
							// Which one is said by the pointer of the device, so by CSS.
							<>
								<span className="pointer-coarse:hidden">{s.keyHint}</span>
								<span className="hidden pointer-coarse:inline">{s.touchHint}</span>
							</>
						)}
					</p>
				</div>
			</div>
		</form>
	);
}
