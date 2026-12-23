import { messageCounter, newClientCmdId, normalizeText, type Channel } from "@rpg/core";
import { cn } from "cn";
import { Loader2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { SendError } from "@/features/composer/SendError";
import { ApiError, editMessage } from "@/services/api";
import {
	editChanged,
	editClosed,
	editFailed,
	editSending,
	type Editing,
} from "@/store/composerSlice";
import { useAppDispatch } from "@/store/hooks";
import { eventsReceived } from "@/store/tableSlice";
import { errorText, strings } from "@/strings";
import { EDIT_BOX_ID } from "./editing";

const s = strings.edit;

const fillRandom = (bytes: Uint8Array<ArrayBuffer>) => crypto.getRandomValues(bytes);

/** 1 to 12 lines of the size the message had: 16/24 in the story, 14/20 in the Conversa. */
const SIZE: Record<Channel, string> = {
	story: "max-h-[calc(12*1.5rem+1rem+2px)] text-base leading-6 md:text-base",
	conversation: "max-h-[calc(12*1.25rem+1.375rem+2px)] py-2.75 text-sm leading-5 md:text-sm",
};

/**
 * UI-SPEC "Edição no lugar" (FEED-05): the author's message with its text in a box. The text and
 * the pending id live in the store (composerSlice.editing), so nothing drawn around it loses them.
 * A failed save keeps both, and the same text goes again with the same clientCmdId.
 */
export function EditBox({ editing, channel }: { editing: Editing; channel: Channel }) {
	const dispatch = useAppDispatch();
	const boxRef = useRef<HTMLTextAreaElement>(null);
	const { tableId, seq, original, text, pending, sendState } = editing;
	const counter = messageCounter(text);
	const sending = sendState === "sending";
	const canSave = counter.sendable && normalizeText(text) !== original && !sending;

	useEffect(() => {
		const box = boxRef.current;
		if (!box) return;
		box.focus();
		box.setSelectionRange(box.value.length, box.value.length);
	}, []);

	async function save() {
		if (!canSave) return;
		const signature = JSON.stringify({ seq, text });
		const cmdId = pending?.signature === signature ? pending.cmdId : newClientCmdId(fillRandom);
		dispatch(editSending({ cmdId, signature }));
		try {
			const { event } = await editMessage(tableId, seq, { text, clientCmdId: cmdId });
			dispatch(eventsReceived({ tableId, events: [event] }));
			dispatch(editClosed({ cmdId }));
		} catch (error) {
			dispatch(editFailed({ cmdId, code: error instanceof ApiError ? error.code : "internal" }));
		}
	}

	return (
		<form
			className="flex flex-col gap-2"
			onSubmit={(event) => {
				event.preventDefault();
				void save();
			}}
		>
			<Textarea
				ref={boxRef}
				id={EDIT_BOX_ID}
				rows={1}
				value={text}
				onChange={(event) => dispatch(editChanged({ text: event.target.value }))}
				aria-label={s.boxLabel}
				aria-invalid={counter.over || undefined}
				readOnly={sending}
				className={cn("min-h-11 resize-none overflow-y-auto", SIZE[channel])}
			/>
			<div className="flex flex-wrap items-center justify-end gap-2">
				<Button
					type="button"
					variant="ghost"
					className="h-11"
					disabled={sending}
					onClick={() => dispatch(editClosed())}
				>
					{s.discard}
				</Button>
				<Button type="submit" className="h-11" disabled={!canSave}>
					{sending && <Loader2 className="animate-spin" aria-hidden="true" />}
					{sending ? s.saving : s.save}
				</Button>
			</div>
			{sendState === "failed" && (
				<SendError
					error={
						editing.failedWith === "chapter_closed" || editing.failedWith === "not_author"
							? errorText[editing.failedWith]()
							: s.saveError
					}
					disabled={!canSave}
					onRetry={() => void save()}
				/>
			)}
		</form>
	);
}
