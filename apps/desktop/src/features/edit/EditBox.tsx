import {
	channelOf,
	editRefusal,
	messageCounter,
	newClientCmdId,
	normalizeText,
	textsOf,
	type Channel,
	type CurrentEvent,
} from "@rpg/core";
import { cn } from "cn";
import { Loader2 } from "lucide-react";
import {
	useEffect,
	useEffectEvent,
	useId,
	useLayoutEffect,
	useRef,
	type KeyboardEvent,
} from "react";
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
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { eventsReceived, reportRefusal } from "@/store/tableSlice";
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
 *
 * When the session of the message closes meanwhile, a new text stays here to be copied, read-only,
 * and one that changes nothing just goes away. Reopening the session makes it editable again.
 */
export function EditBox({ editing, event }: { editing: Editing; event: CurrentEvent }) {
	const dispatch = useAppDispatch();
	const formRef = useRef<HTMLFormElement>(null);
	const boxRef = useRef<HTMLTextAreaElement>(null);
	const noteId = useId();
	// During the grace of a drop it still counts as connected, like in the composers.
	const { online } = useConnectionView();
	const { tableId, seq, text, pending, sendState, failedWith, refusedRevision } = editing;
	const { chapters, chaptersRevision } = useAppSelector((state) => state.table.feed);
	const channel = channelOf(event);
	const counter = messageCounter([text]);
	const sending = sendState === "sending";
	// The server's 409 can arrive before the list that says the session closed. A save on its way
	// waits for its answer: it may have arrived in time.
	const refused = refusedRevision !== undefined;
	const closed =
		!sending &&
		((refused && refusedRevision === chaptersRevision) ||
			editRefusal({ original: event, seatId: event.seatId, chapters }) === "chapter_closed");
	const sameAsNow = normalizeText(text) === textsOf(event.blocks).join("\n\n");
	const nothingToCopy = counter.count === 0 || !isChanged(editing) || sameAsNow;
	const empty = counter.count === 0 && !closed;
	// Also against what the message says now: a save whose answer was lost may have changed it, and
	// then the text of the beginning is a change too.
	const changes = isChanged(editing) || !sameAsNow;
	const canSave = online && counter.sendable && changes && !sending && !closed;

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

	const closeAlone = useEffectEvent(() => {
		if (formRef.current?.contains(document.activeElement)) giveFocusBack();
		dispatch(editClosed());
	});
	// Before the paint, so the box is never seen in a state that is about to go.
	useLayoutEffect(() => {
		if (closed && nothingToCopy) closeAlone();
	}, [closed, nothingToCopy]);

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
			const { event } = await editMessage(tableId, seq, { texts: [text], clientCmdId: cmdId });
			dispatch(eventsReceived({ tableId, events: [event] }));
			giveFocusBack();
			dispatch(editClosed({ cmdId }));
		} catch (error) {
			const code = error instanceof ApiError ? error.code : "internal";
			const noSession = code === "chapter_closed";
			dispatch(
				editFailed({ cmdId, code, ...(noSession && { refusedRevision: chaptersRevision }) }),
			);
			dispatch(reportRefusal(tableId, error));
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
				aria-describedby={empty || closed ? noteId : undefined}
				aria-invalid={(!closed && (counter.over || empty)) || undefined}
				readOnly={sending || closed}
				className={cn("min-h-11 resize-none overflow-y-auto", SIZE[channel])}
			/>
			{!closed && <MessageCounter counter={counter} />}
			{empty && (
				<p id={noteId} className="text-sm text-destructive">
					{s.empty}
				</p>
			)}
			<div className="flex flex-wrap items-center gap-2">
				{closed ? (
					<p key="closed" id={noteId} role="alert" className="text-sm text-muted-foreground">
						{errorText.chapter_closed()}
					</p>
				) : (
					<p key="hint" className="text-sm text-muted-foreground">
						{online ? s.keyHint : strings.composer.offlineHint}
					</p>
				)}
				<div className="ml-auto flex flex-wrap justify-end gap-2">
					<Button
						type="button"
						variant="ghost"
						className="h-11"
						disabled={sending}
						onClick={discard}
					>
						{closed ? s.close : s.discard}
					</Button>
					{!closed && (
						<Button type="submit" className="h-11" disabled={!canSave}>
							{sending && <Loader2 className="animate-spin" aria-hidden="true" />}
							{sending ? s.saving : s.save}
						</Button>
					)}
				</div>
			</div>
			{/* A refusal for a closed session is the note above, and means nothing once it reopened. */}
			{sendState === "failed" && !closed && !refused && (
				<SendError
					error={failedWith === "not_author" ? errorText[failedWith]() : s.saveError}
					disabled={!canSave}
					onRetry={() => void save()}
				/>
			)}
		</form>
	);
}
