import { cn } from "cn";
import { Loader2, Send } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { COMPOSER_IDS } from "@/features/composer/ids";
import { MessageCounter } from "@/features/composer/MessageCounter";
import { SendError } from "@/features/composer/SendError";
import { useMessageSender } from "@/features/composer/useMessageSender";
import { RecipientPicker } from "@/features/whisper/RecipientPicker";
import { WhisperBlocked } from "@/features/whisper/WhisperBlocked";
import { WhisperHint } from "@/features/whisper/WhisperHint";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";

const s = strings.conversation;

/** A Conversa message has no type: it is its text and who receives it. */
const BODY = {};

/**
 * UI-SPEC "Compositor da Conversa": one box (1 to 6 lines) and a secondary icon button, since the
 * story's "Enviar" is the main action of the screen. Same "Para:" (D-07) and same sending rules
 * as the story, and it works with or without an open session (D-08).
 */
export function ConversationComposer({ tableId }: { tableId: string }) {
	const sender = useMessageSender({ tableId, channel: "conversation", body: BODY });
	const { text, setText, sendState, error, canSend, send, counter, connected, opening } = sender;
	const { boxRef, onKeyDown, destination } = sender;
	const whispering = destination.kind !== "table";
	const seated = useAppSelector(({ table }) =>
		table.seats.some((seat) => seat.id === table.mySeatId),
	);
	// The hint above the box and the "left the table" sentence below it never show together.
	const destinationId = useId();
	const sending = sendState === "sending";

	return (
		<form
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
					ref={boxRef}
					id={COMPOSER_IDS.conversation}
					rows={1}
					value={text}
					onChange={(event) => setText(event.target.value)}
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
