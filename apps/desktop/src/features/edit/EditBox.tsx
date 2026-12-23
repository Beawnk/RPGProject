import { messageCounter, newClientCmdId, type Channel } from "@rpg/core";
import { cn } from "cn";
import { Loader2 } from "lucide-react";
import { useEffect, useId, useRef, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MessageCounter } from "@/features/composer/MessageCounter";
import { SendError } from "@/features/composer/SendError";
import { useConnectionView } from "@/features/connection/useConnectionView";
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
import { EDIT_BOX_ID, editButtonId, isChanged } from "./editing";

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
 * A failed save keeps both, and the same text goes again with the same clientCmdId. Enter saves,
 * Shift+Enter breaks the line, Esc discards without asking, and an IME composition does none.
 */
export function EditBox({ editing, channel }: { editing: Editing; channel: Channel }) {
	const dispatch = useAppDispatch();
	const formRef = useRef<HTMLFormElement>(null);
	const boxRef = useRef<HTMLTextAreaElement>(null);
	const emptyId = useId();
	// During the grace of a drop it still counts as connected, like in the composers.
	const { online } = useConnectionView();
	const { tableId, seq, text, pending, sendState, failedWith } = editing;
	const counter = messageCounter(text);
	const empty = counter.count === 0;
	const sending = sendState === "sending";
	const canSave = online && counter.sendable && isChanged(editing) && !sending;

	// Only from its own pencil: a box drawn again (another tab, the Sheet) takes no focus.
	useEffect(() => {
		const box = boxRef.current;
		if (!box || document.activeElement?.id !== editButtonId(seq)) return;
		box.focus({ preventScroll: true });
		box.setSelectionRange(box.value.length, box.value.length);
		// The buttons below the box have to be in sight too. (jsdom has no scrollIntoView.)
		formRef.current?.scrollIntoView?.({ block: "nearest" });
	}, [seq]);

	/** Before the box goes away: back to the pencil, unless the person already went elsewhere. */
	function giveFocusBack() {
		const form = formRef.current;
		const active = document.activeElement;
		const free = active === null || active === document.body;
		if (!free && !form?.contains(active)) return;
		// With no pencil (the session closed meanwhile), the list keeps the keyboard in place.
		const target =
			document.getElementById(editButtonId(seq)) ?? form?.closest<HTMLElement>('[role="log"]');
		target?.focus();
	}

	function discard() {
		if (sending) return;
		giveFocusBack();
		dispatch(editClosed());
	}

	async function save() {
		if (!canSave) return;
		const signature = JSON.stringify({ seq, text });
		const cmdId = pending?.signature === signature ? pending.cmdId : newClientCmdId(fillRandom);
		dispatch(editSending({ cmdId, signature }));
		try {
			const { event } = await editMessage(tableId, seq, { text, clientCmdId: cmdId });
			dispatch(eventsReceived({ tableId, events: [event] }));
			giveFocusBack();
			dispatch(editClosed({ cmdId }));
		} catch (error) {
			dispatch(editFailed({ cmdId, code: error instanceof ApiError ? error.code : "internal" }));
		}
	}

	function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
		if (event.nativeEvent.isComposing) return;
		if (event.key === "Escape") discard();
		if (event.key !== "Enter" || event.shiftKey) return;
		event.preventDefault();
		void save();
	}

	return (
		<form
			ref={formRef}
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
				onKeyDown={onKeyDown}
				aria-label={s.boxLabel}
				aria-describedby={empty ? emptyId : undefined}
				aria-invalid={counter.over || empty || undefined}
				readOnly={sending}
				className={cn("min-h-11 resize-none overflow-y-auto", SIZE[channel])}
			/>
			<MessageCounter counter={counter} />
			{empty && (
				<p id={emptyId} className="text-sm text-destructive">
					{s.empty}
				</p>
			)}
			<div className="flex flex-wrap items-center gap-2">
				<p className="text-sm text-muted-foreground">
					{online ? s.keyHint : strings.composer.offlineHint}
				</p>
				<div className="ml-auto flex flex-wrap justify-end gap-2">
					<Button
						type="button"
						variant="ghost"
						className="h-11"
						disabled={sending}
						onClick={discard}
					>
						{s.discard}
					</Button>
					<Button type="submit" className="h-11" disabled={!canSave}>
						{sending && <Loader2 className="animate-spin" aria-hidden="true" />}
						{sending ? s.saving : s.save}
					</Button>
				</div>
			</div>
			{sendState === "failed" && (
				<SendError
					error={
						failedWith === "chapter_closed" || failedWith === "not_author"
							? errorText[failedWith]()
							: s.saveError
					}
					disabled={!canSave}
					onRetry={() => void save()}
				/>
			)}
		</form>
	);
}
