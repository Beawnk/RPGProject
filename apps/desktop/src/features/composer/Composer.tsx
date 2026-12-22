import type { MessageType } from "@rpg/core";
import { cn } from "cn";
import { Footprints, Loader2, MessageCircle, ScrollText, Send } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { RecipientPicker } from "@/features/whisper/RecipientPicker";
import { WhisperBlocked } from "@/features/whisper/WhisperBlocked";
import { WhisperHint } from "@/features/whisper/WhisperHint";
import { modeChosen, type PlayerMode } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";
import { STORY_COMPOSER_ID } from "./ids";
import { MessageCounter } from "./MessageCounter";
import { SendError } from "./SendError";
import { useMessageSender } from "./useMessageSender";

const s = strings.composer;

const PLAYER_COPY: Record<PlayerMode, { helper: string; placeholder: string }> = {
	action: { helper: s.actionHelper, placeholder: s.actionPlaceholder },
	speech: { helper: s.speechHelper, placeholder: s.speechPlaceholder },
};

/**
 * The composer at the bottom of S5 (UI-SPEC "Compositor"). The GM narrates (D-09); a player
 * picks action or speech (D-08), and both choose who receives it (FEED-04). Draft, counter, send
 * and retry come from useMessageSender.
 */
export function Composer({ tableId }: { tableId: string }) {
	const dispatch = useAppDispatch();
	const myRole = useAppSelector((state) => {
		const { seats, mySeatId } = state.table;
		return seats.find((seat) => seat.id === mySeatId)?.role;
	});
	const isGm = myRole === "gm";
	const mode = useAppSelector((state) => state.composer.modeByTable[tableId] ?? "action");

	const type: MessageType = isGm ? "narration" : mode;
	const sender = useMessageSender({ tableId, channel: "story", body: { type } });
	const { text, setText, sendState, error, canSend, send, counter, connected, opening } = sender;
	const { boxRef, onKeyDown, destination } = sender;
	const whispering = destination.kind !== "table";
	// The hint above the box and the "left the table" sentence below it never show together.
	const destinationId = useId();
	const sending = sendState === "sending";
	const placeholder = opening
		? s.connecting
		: isGm
			? s.gmPlaceholder
			: PLAYER_COPY[mode].placeholder;

	return (
		<form
			className="flex flex-col gap-2"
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
						<ToggleGroup
							type="single"
							variant="outline"
							aria-label={s.typeLabel}
							value={mode}
							onValueChange={(value) => {
								if (value !== "action" && value !== "speech") return;
								dispatch(modeChosen({ tableId, mode: value }));
							}}
						>
							<ToggleGroupItem
								value="action"
								className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
							>
								<Footprints aria-hidden="true" />
								{s.action}
							</ToggleGroupItem>
							<ToggleGroupItem
								value="speech"
								className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
							>
								<MessageCircle aria-hidden="true" />
								{s.speech}
							</ToggleGroupItem>
						</ToggleGroup>
					)}
					<RecipientPicker tableId={tableId} channel="story" />
					<p className="text-sm text-muted-foreground">
						{isGm ? s.gmHelper : PLAYER_COPY[mode].helper}
					</p>
				</div>
			)}

			<WhisperHint id={destinationId} destination={destination} />

			<div className="flex items-end gap-2">
				<Textarea
					ref={boxRef}
					id={STORY_COMPOSER_ID}
					rows={1}
					value={text}
					onChange={(event) => setText(event.target.value)}
					onKeyDown={onKeyDown}
					placeholder={placeholder}
					aria-label={placeholder}
					aria-describedby={whispering ? destinationId : undefined}
					aria-invalid={counter.over || undefined}
					readOnly={sending}
					disabled={opening}
					className={cn(
						"max-h-[calc(12*1.5rem+1rem+2px)] min-h-11 resize-none overflow-y-auto text-base leading-6 md:text-base",
						whispering && "border-dashed border-whisper-border",
					)}
				/>
				<Button
					type="submit"
					className="h-11"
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

			<div className="flex items-start justify-between gap-4 text-sm">
				<p className="text-muted-foreground">{connected ? s.keyHint : s.offlineHint}</p>
				<MessageCounter counter={counter} />
			</div>

			{myRole !== undefined && <WhisperBlocked id={destinationId} destination={destination} />}
			{error && <SendError error={error} disabled={!connected} onRetry={() => void send()} />}
		</form>
	);
}
