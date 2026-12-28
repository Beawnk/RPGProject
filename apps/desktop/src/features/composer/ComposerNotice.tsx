import { WhisperBlocked } from "@/features/whisper/WhisperBlocked";
import { strings } from "@/strings";
import { SendError } from "./SendError";
import type { MessageSender } from "./useMessageSender";

/**
 * What keeps a composer from sending, one notice at a time (Phase 2.1 UI-SPEC): first the answer
 * that is no longer valid, then the whisper with nobody left, then the send that failed. `id` ties
 * the second one to the boxes.
 */
export function ComposerNotice({ id, sender }: { id: string; sender: MessageSender }) {
	const { replyUnavailable, destination, locked, error, connected, retry } = sender;
	if (replyUnavailable) {
		return (
			<p role="alert" className="text-sm text-destructive">
				{strings.reply.unavailable}
			</p>
		);
	}
	if (destination.kind === "blocked") {
		return <WhisperBlocked id={id} destination={destination} locked={locked} />;
	}
	return error && <SendError error={error} disabled={!connected} onRetry={() => void retry()} />;
}
