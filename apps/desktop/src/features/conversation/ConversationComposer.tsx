import { cn } from "cn";
import { Loader2, Send } from "lucide-react";
import { useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { COMPOSER_IDS } from "@/features/composer/ids";
import { MessageCounter } from "@/features/composer/MessageCounter";
import { SendError } from "@/features/composer/SendError";
import { focusMark } from "@/features/composer/useDraftBlocks";
import { useMessageSender } from "@/features/composer/useMessageSender";
import { RecipientPicker } from "@/features/whisper/RecipientPicker";
import { WhisperBlocked } from "@/features/whisper/WhisperBlocked";
import { WhisperHint } from "@/features/whisper/WhisperHint";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";

const s = strings.conversation;

/**
 * UI-SPEC "Compositor da Conversa": one box (1 to 6 lines) and a secondary icon button, since the
 * story's "Enviar" is the main action of the screen. Same "Para:" (D-07) and same sending rules
 * as the story, and it works with or without an open session (D-08).
 */
export function ConversationComposer({ tableId }: { tableId: string }) {
	const formRef = useRef<HTMLFormElement>(null);
	const sender = useMessageSender({ tableId, channel: "conversation", type: "ooc", formRef });
	const { draft, sendState, error, canSend, send, counter, connected, opening } = sender;
	const { onKeyDown, destination } = sender;
	// The Conversa is one `ooc` block: it has no "+" (Phase 2.1 UI-SPEC "Mestre e Conversa").
	const block = draft.blocks[0]!;
	const whispering = destination.kind !== "table";
	const seated = useAppSelector(({ table }) =>
		table.seats.some((seat) => seat.id === table.mySeatId),
	);
	// The hint above the box and the "left the table" sentence below it never show together.
	const destinationId = useId();
	const sending = sendState === "sending";

	return (
		<form
			ref={formRef}
			className="flex flex-col gap-2"
			onSubmit={(event) => {
				event.preventDefault();
				void send();
			}}
		>
			{seated && <RecipientPicker tableId={tableId} channel="conversation" />}
			<WhisperHint id={destinationId} destination={destination} />
			<div className="flex items-end gap-2">
				<Textarea
					id={COMPOSER_IDS.conversation}
					data-focus={focusMark({ id: block.id, part: "box" })}
					rows={1}
					value={block.text}
					onChange={(event) => draft.setText(block.id, event.target.value)}
					onKeyDown={onKeyDown}
					placeholder={opening ? strings.composer.connecting : s.placeholder}
					aria-label={s.boxLabel}
					aria-describedby={whispering ? destinationId : undefined}
					aria-invalid={counter.over || undefined}
					readOnly={sending}
					disabled={opening}
					className={cn(
						"max-h-[calc(6*1.25rem+1.375rem+2px)] min-h-11 resize-none overflow-y-auto py-2.75 text-sm leading-5 md:text-sm",
						whispering && "border-dashed border-whisper-border",
					)}
				/>
				<Tooltip>
					<TooltipTrigger asChild>
						<Button
							type="submit"
							variant="secondary"
							size="icon"
							className="size-11"
							aria-label={whispering ? strings.whisper.sendLabel : s.sendLabel}
							disabled={!canSend}
						>
							{sending ? (
								<Loader2 className="animate-spin" aria-hidden="true" />
							) : (
								<Send aria-hidden="true" />
							)}
						</Button>
					</TooltipTrigger>
					<TooltipContent>{strings.composer.send}</TooltipContent>
				</Tooltip>
			</div>
			<MessageCounter counter={counter} />
			{seated && <WhisperBlocked id={destinationId} destination={destination} />}
			{error && <SendError error={error} disabled={!connected} onRetry={() => void send()} />}
		</form>
	);
}
