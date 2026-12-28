import { Loader2, ScrollText, Send } from "lucide-react";
import { useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { RecipientPicker } from "@/features/whisper/RecipientPicker";
import { WhisperBlocked } from "@/features/whisper/WhisperBlocked";
import { WhisperHint } from "@/features/whisper/WhisperHint";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { AddBlockMenu } from "./AddBlockMenu";
import { BlockEditor, BlockTypeButton } from "./BlockEditor";
import { openingType, PLAYER_TYPES } from "./blockTypes";
import { isEmptyBlock } from "./draftBlocks";
import { STORY_COMPOSER_ID } from "./ids";
import { MessageCounter } from "./MessageCounter";
import { SendError } from "./SendError";
import { useMessageSender } from "./useMessageSender";

const s = strings.composer;

/**
 * The composer at the bottom of S5 (UI-SPEC "Compositor"; Phase 2.1 "Compositor da história"). The
 * GM narrates (D-09) in one block; a player writes actions and speeches, as many blocks as the
 * message needs (FEED-10), and both choose who receives it (FEED-04). Draft, counter, send and
 * retry come from useMessageSender.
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
	const { draft, sendState, error, canSend, send, counter, connected, opening } = sender;
	const { onKeyDown, destination } = sender;
	const { blocks } = draft;
	const many = blocks.length > 1;
	/** A player's only block: its type and helper share the line of the destination. */
	const first = blocks[0]!;
	const only = !many && (first.type === "action" || first.type === "speech") ? first.type : null;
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
					<RecipientPicker tableId={tableId} channel="story" />
					{(isGm || only) && (
						<p className="text-sm text-muted-foreground">
							{isGm ? s.gmHelper : only === "speech" ? s.speechAddHelper : s.addHelper}
						</p>
					)}
				</div>
			)}

			<WhisperHint id={destinationId} destination={destination} />

			<div className="flex flex-col gap-2">
				{blocks.map((block, index) => (
					<BlockEditor
						key={block.id}
						block={block}
						place={many ? { n: index + 1, total: blocks.length } : undefined}
						id={index === blocks.length - 1 ? STORY_COMPOSER_ID : undefined}
						opening={opening}
						sending={sending}
						// The excess is of the message: every box with text shows it.
						invalid={counter.over && !isEmptyBlock(block)}
						whispering={whispering}
						describedBy={whispering ? destinationId : undefined}
						onChange={(text) => draft.setText(block.id, text)}
						onKeyDown={onKeyDown}
						onSwap={() => draft.swap(block.id)}
						onMoveUp={() => draft.moveUp(block.id)}
						onRemove={() => draft.remove(block.id)}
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

			<div className="flex items-center gap-2">
				<AddBlockMenu
					role={myRole}
					channel="story"
					disabled={opening || sending}
					full={!draft.canAdd}
					onAdd={draft.add}
					onClosedAfterAdd={draft.applyFocus}
				/>
				<p className="min-w-0 flex-1 text-sm text-muted-foreground">
					{!draft.canAdd ? s.blockLimit : connected ? s.keyHint : s.offlineHint}
				</p>
				<MessageCounter counter={counter} />
				<Button
					type="submit"
					className="ml-auto shrink-0"
					aria-label={whispering ? strings.whisper.sendLabel : s.sendLabel}
					disabled={!canSend}
				>
					{sending ? (
						<Loader2 className="animate-spin" aria-hidden="true" />
					) : (
						<Send aria-hidden="true" />
					)}
					{sending ? s.sending : s.send}
				</Button>
			</div>

			{myRole !== undefined && <WhisperBlocked id={destinationId} destination={destination} />}
			{error && <SendError error={error} disabled={!connected} onRetry={() => void send()} />}
		</form>
	);
}
