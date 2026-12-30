import {
	channelOf,
	editRefusal,
	isTextBlock,
	messageCounter,
	newClientCmdId,
	normalizeText,
	textsOf,
	type Channel,
	type CurrentEvent,
	type TextBlockType,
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
import { PLAYER_TYPES } from "@/features/composer/blockTypes";
import { MessageCounter } from "@/features/composer/MessageCounter";
import { SendError } from "@/features/composer/SendError";
import { useConnectionView } from "@/features/connection/useConnectionView";
import { BlockList } from "@/features/feed/BlockList";
import { ApiError, editMessage } from "@/services/api";
import {
	editChanged,
	editClosed,
	editFailed,
	editFocused,
	editSending,
	type Editing,
} from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { eventsReceived, reportRefusal } from "@/store/tableSlice";
import { errorText, strings } from "@/strings";
import { EDIT_BOX_ID, editButtonId, isChanged, sameTexts } from "./editing";

const s = strings.edit;

const fillRandom = (bytes: Uint8Array<ArrayBuffer>) => crypto.getRandomValues(bytes);

/** The text size the message had: 16/24 in the story, 14/20 in the Conversa. */
const SIZE: Record<Channel, string> = {
	story: "text-base leading-6 md:text-base",
	conversation: "py-2.75 text-sm leading-5 md:text-sm",
};

/** 12 lines of that size. Only a single box stops there and scrolls; more of them just grow. */
const ONE_BOX: Record<Channel, string> = {
	story: "max-h-[calc(12*1.5rem+1rem+2px)] overflow-y-auto",
	conversation: "max-h-[calc(12*1.25rem+1.375rem+2px)] overflow-y-auto",
};

/** The word above a box and its name, for the types that come in messages of several blocks. */
const PLAYER_BOX: Partial<
	Record<TextBlockType, { word: string; name: (n: number, total: number) => string }>
> = {
	action: { word: strings.feed.action, name: s.actionBoxLabel },
	speech: { word: strings.feed.speech, name: s.speechBoxLabel },
};

/** Above a box of several: the box loses the italic, the rule and the balloon that told its type. */
function BoxType({ type }: { type: TextBlockType }) {
	if (type !== "action" && type !== "speech") return null;
	const { icon: Icon, color } = PLAYER_TYPES[type];
	return (
		<span className={cn("flex items-center gap-1 text-sm font-medium", color)}>
			<Icon className="size-4 shrink-0" aria-hidden="true" />
			{PLAYER_BOX[type]!.word}
		</span>
	);
}

/**
 * UI-SPEC "Edição no lugar" (FEED-05) and Phase 2.1 "Edição": the author's message with a box for
 * each of its texts, in order. Only the texts change: types, order and number of blocks stay as
 * sent (D-05), so nothing here adds, moves or removes one. The texts and the pending id live in the
 * store (composerSlice.editing), so nothing drawn around it loses them. A failed save keeps both,
 * and the same texts go again with the same clientCmdId. Enter saves the whole message,
 * Shift+Enter breaks the line, Esc discards without asking, and an IME composition does none.
 *
 * A box left empty keeps the whole edit from being saved. Every box carries `data-owns-escape`:
 * the Sheet around them leaves Esc to them (TableScreen).
 *
 * When the session of the message closes meanwhile, a new text stays here to be copied, read-only,
 * and one that changes nothing just goes away. Reopening the session makes it editable again.
 */
export function EditBox({ editing, event }: { editing: Editing; event: CurrentEvent }) {
	const dispatch = useAppDispatch();
	const formRef = useRef<HTMLFormElement>(null);
	const noteId = useId();
	// During the grace of a drop it still counts as connected, like in the composers.
	const { online } = useConnectionView();
	const { tableId, seq, texts, pending, sendState, failedWith, refusedRevision } = editing;
	const { openedFrom, awaitsFocus } = editing;
	const { chapters, chaptersRevision } = useAppSelector((state) => state.table.feed);
	const channel = channelOf(event);
	const textBlocks = event.blocks.filter(isTextBlock);
	const many = event.blocks.length > 1;
	const counter = messageCounter(texts);
	const sending = sendState === "sending";
	// The server's 409 can arrive before the list that says the session closed. A save on its way
	// waits for its answer: it may have arrived in time.
	const refused = refusedRevision !== undefined;
	const closed =
		!sending &&
		((refused && refusedRevision === chaptersRevision) ||
			editRefusal({ original: event, seatId: event.seatId, chapters }) === "chapter_closed");
	const sameAsNow = sameTexts(texts, textsOf(event.blocks));
	const nothingToCopy = counter.count === 0 || !isChanged(editing) || sameAsNow;
	const blank = texts.map((text) => normalizeText(text) === "");
	const hasBlank = !closed && blank.includes(true);
	// Also against what the message says now: a save whose answer was lost may have changed it, and
	// then the text of the beginning is a change too.
	const changes = isChanged(editing) || !sameAsNow;
	const canSave = online && counter.sendable && !hasBlank && changes && !sending && !closed;

	// Once, when the edit is opened: a box drawn again (another tab, the Sheet) takes no focus.
	useEffect(() => {
		const box = formRef.current?.querySelector("textarea");
		if (!awaitsFocus || !box) return;
		dispatch(editFocused());
		box.focus({ preventScroll: true });
		box.setSelectionRange(box.value.length, box.value.length);
		// The buttons below the box have to be in sight too. (jsdom has no scrollIntoView.)
		formRef.current?.scrollIntoView?.({ block: "nearest" });
	}, [awaitsFocus, dispatch]);

	/**
	 * Before the box goes away: back to where the edit was opened, the pencil or the message, unless
	 * the person already went elsewhere.
	 */
	function giveFocusBack() {
		const form = formRef.current;
		const active = document.activeElement;
		const free = active === null || active === document.body;
		if (!free && !form?.contains(active)) return;
		// With no pencil (the session closed meanwhile), the list keeps the keyboard in place.
		const origin =
			openedFrom === "menu"
				? form?.closest<HTMLElement>("article")
				: document.getElementById(editButtonId(seq));
		(origin ?? form?.closest<HTMLElement>('[role="log"]'))?.focus();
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

	/** "Tentar novamente" leaves the screen with its error: the keyboard goes to the last box. */
	function retry() {
		[...(formRef.current?.querySelectorAll("textarea") ?? [])].at(-1)?.focus();
		void save();
	}

	async function save() {
		if (!canSave) return;
		const signature = JSON.stringify({ seq, texts });
		const cmdId = pending?.signature === signature ? pending.cmdId : newClientCmdId(fillRandom);
		dispatch(editSending({ cmdId, signature }));
		try {
			const { event } = await editMessage(tableId, seq, { texts, clientCmdId: cmdId });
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
			<div
				role={many ? "group" : undefined}
				aria-label={many ? s.groupLabel : undefined}
				className="flex flex-col gap-2"
			>
				{event.blocks.map((block, position) => {
					// What is not text has no box and stays in its place, drawn as in the message (D-06).
					if (!isTextBlock(block)) {
						return <BlockList key={position} blocks={[block]} size={channel} />;
					}
					const index = textBlocks.indexOf(block);
					const text = texts[index]!;
					const named = many ? PLAYER_BOX[block.type] : undefined;
					return (
						// The order and the number of blocks never change once sent (D-05).
						<div key={position} className="flex flex-col gap-1">
							{many && <BoxType type={block.type} />}
							<Textarea
								id={index === 0 ? EDIT_BOX_ID : undefined}
								rows={1}
								value={text}
								onChange={(event) => dispatch(editChanged({ index, text: event.target.value }))}
								onKeyDown={onKeyDown}
								aria-label={named?.name(position + 1, event.blocks.length) ?? s.boxLabel}
								aria-describedby={closed || (hasBlank && blank[index]) ? noteId : undefined}
								aria-invalid={(!closed && (counter.over || blank[index])) || undefined}
								data-owns-escape
								readOnly={sending || closed}
								className={cn("min-h-11 resize-none", SIZE[channel], !many && ONE_BOX[channel])}
							/>
						</div>
					);
				})}
			</div>
			{!closed && <MessageCounter counter={counter} />}
			{hasBlank && (
				<p id={noteId} className="text-sm text-destructive">
					{many ? s.emptyBlock : s.empty}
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
					<Button type="button" variant="ghost" disabled={sending} onClick={discard}>
						{closed ? s.close : s.discard}
					</Button>
					{!closed && (
						<Button type="submit" disabled={!canSave}>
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
					onRetry={retry}
				/>
			)}
		</form>
	);
}
