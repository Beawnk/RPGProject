import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { Channel, ErrorCode, Quote, TableEvent, TextBlockType } from "@rpg/core";
import { hasWrittenText } from "@/features/composer/draftBlocks";
import {
	cancelReply,
	startReply,
	type ReplyDraft,
	type ReplyReader,
} from "@/features/reply/replyDraft";
import { sameTableId } from "@/lib/sameTableId";
import { tableRefused } from "./tableSlice";

/** D-08: the two kinds of block a player writes in the story. */
export type PlayerBlockType = "action" | "speech";

/** Phase 2 D-06: the two tabs of the column beside the story. */
export type TableTab = "conversation" | "participants";

/** UI-SPEC "Abas História | Sussurros": the GM's two views of the session on screen. */
export type StoryTab = "story" | "whispers";

export type SendState = "idle" | "sending" | "failed";

/** One block being written. `id` tells the boxes apart on screen and is never sent. */
export interface DraftBlock {
	id: string;
	type: TextBlockType;
	text: string;
}

/** A block with text that "Desfazer" can still put back, and the place it had. */
export interface RemovedBlock {
	block: DraftBlock;
	index: number;
}

/**
 * FEED-11: the message a draft answers. Its window may go away while the answer is written, so what
 * the answer depends on is kept here, with the excerpt of the moment it was chosen (currentExcerpt
 * finds a newer one).
 */
export interface DraftReply extends Pick<Quote, "excerpt" | "textSeq"> {
	original: Pick<TableEvent, "seq" | "seatId" | "audience" | "chapterNumber">;
}

/** The answer in progress in a draft. */
export interface ReplyInProgress extends DraftReply {
	/**
	 * Phase 2.1 D-10: the seats "Para:" had before the first of a run of answers to whispers, to give
	 * back if nothing gets written. Null in the answer to a public message, which never changes it.
	 */
	before: string[] | null;
}

/** What a person is writing in one composer of one table. */
export interface Draft {
	/** FEED-10: in order. Empty while untouched: the composer then draws one empty block. */
	blocks: DraftBlock[];
	removed: RemovedBlock | null;
	/** The answer in progress. Only choosing another message, cancelling or sending changes it. */
	reply: ReplyInProgress | null;
	/**
	 * Set when the server refused the answer. The original will not become valid again, so it stays
	 * until the answer is cancelled or another message is chosen, whatever changes in the text.
	 */
	replyRefused?: true;
	/**
	 * The seats that will read what was written before they entered "Para:", by answering a whisper
	 * (replyDraft.ts newReaders). Outside `reply`, since the notice about them outlives the answer: it
	 * ends with the text, with a change of "Para:" by hand or with the send.
	 */
	warned: string[];
	/**
	 * Counts the times an answer changed "Para:" with nothing written. The boxes are drawn anew each
	 * time (it is in their key), so the browser's own Ctrl+Z has no erased secret to bring back in
	 * front of other people (T-02.1-07-03).
	 */
	boxEpoch: number;
	/**
	 * The last send that has no answer yet or failed. `signature` is the JSON of everything that
	 * was sent except the id, so the same content reuses the id and any change gets a new one.
	 */
	pending: { cmdId: string; signature: string } | null;
	sendState: SendState;
	/**
	 * Set when the last send was refused because no session was open: the chapter revision the
	 * sender held. The refusal is about that list only, so it is not shown over a newer one.
	 */
	refusedRevision?: number | null;
}

/** The pencil of the header, or "Editar mensagem" in the menu of a held message. */
export type EditOrigin = "pencil" | "menu";

/** FEED-05: the one message being edited, with its new texts. */
export interface Editing {
	tableId: string;
	seq: number;
	/** The texts of the message when the edit started, one per text block, in order. */
	original: string[];
	texts: string[];
	/** The last save with no answer yet or failed, with the same rule as Draft.pending. */
	pending: { cmdId: string; signature: string } | null;
	sendState: SendState;
	/** Where the edit was opened from: that is where the focus goes back to when it ends. */
	openedFrom: EditOrigin;
	/** The box has not taken the focus yet: it takes it once, and not again when drawn anew. */
	awaitsFocus: boolean;
	/** Why the last save failed; missing unless `sendState` is "failed". */
	failedWith?: ErrorCode | "network";
	/**
	 * Set when the last save was refused because its session is closed: the chapter revision the
	 * author held. The refusal is about that list only, like Draft.refusedRevision.
	 */
	refusedRevision?: number | null;
}

/** One closing of a session: reopening and closing it again is another one. */
export type ChapterClosing = { number: number; closedAt: number };

/** Kept only while the app is open (UI-SPEC, not persisted). */
export interface ComposerState {
	/** Per table, the type of the first block of the last message this player sent: the next one. */
	firstTypeByTable: Record<string, PlayerBlockType>;
	/** The text lives here, not in the box, so closing a tab or the Sheet never loses it. */
	drafts: Record<string, Partial<Record<Channel, Draft>>>;
	/**
	 * FEED-04, D-07: the seats each composer whispers to, in the order chosen; empty or missing is
	 * "Todos". It stays after a send, and only the person changes it, by hand or by answering a
	 * whisper (replyDraft.ts): forgetting to go back to "Todos" keeps a message too private, while the
	 * opposite would leak a secret.
	 */
	recipients: Record<string, Partial<Record<Channel, string[]>>>;
	tabByTable: Record<string, TableTab>;
	/** The table whose Conversa has its end on the screen right now (null: none); no pill then. */
	conversationEndShown: string | null;
	/** The GM's tab over the story, per table; missing is "História". */
	storyTabByTable: Record<string, StoryTab>;
	/** The closing each table's player already asked "Pedir a próxima sessão" about. */
	askedNext: Record<string, ChapterClosing>;
	/** One edit at a time in the whole app; here, so nothing drawn or closed around it loses it. */
	editing: Editing | null;
}

const initialState: ComposerState = {
	firstTypeByTable: {},
	drafts: {},
	recipients: {},
	tabByTable: {},
	conversationEndShown: null,
	storyTabByTable: {},
	askedNext: {},
	editing: null,
};

export const emptyDraft: Draft = {
	blocks: [],
	removed: null,
	reply: null,
	warned: [],
	boxEpoch: 0,
	pending: null,
	sendState: "idle",
};

type DraftKey = { tableId: string; channel: Channel };

function draftOf(state: ComposerState, { tableId, channel }: DraftKey): Draft {
	const drafts = (state.drafts[tableId] ??= {});
	return (drafts[channel] ??= { ...emptyDraft });
}

/** Every change of what would be sent clears the failure of what was sent before. */
function clearFailure(draft: Draft): void {
	if (draft.sendState === "failed") draft.sendState = "idle";
	delete draft.refusedRevision;
}

/**
 * The answer and "Para:" change together. A message on its way keeps both: what is chosen meanwhile
 * would be erased when it lands.
 */
function changeReply(
	state: ComposerState,
	key: DraftKey,
	change: (now: ReplyDraft) => ReplyDraft,
): void {
	const { tableId, channel } = key;
	const draft = draftOf(state, key);
	if (draft.sendState === "sending") return;
	const recipients = state.recipients[tableId]?.[channel] ?? [];
	const written = hasWrittenText(draft.blocks, draft.removed);
	const next = change({ recipients, reply: draft.reply, warned: draft.warned, written });
	if (next.recipients !== recipients) {
		(state.recipients[tableId] ??= {})[channel] = next.recipients;
		if (!written) draft.boxEpoch += 1;
	}
	draft.reply = next.reply;
	draft.warned = next.warned;
	delete draft.replyRefused;
	clearFailure(draft);
}

const composerSlice = createSlice({
	name: "composer",
	initialState,
	reducers: {
		recipientsChosen: (state, action: PayloadAction<DraftKey & { to: string[] }>) => {
			const { tableId, channel, to } = action.payload;
			(state.recipients[tableId] ??= {})[channel] = to;
			const draft = state.drafts[tableId]?.[channel];
			if (draft) draft.warned = [];
		},
		tabChosen: (state, action: PayloadAction<{ tableId: string; tab: TableTab }>) => {
			state.tabByTable[action.payload.tableId] = action.payload.tab;
		},
		conversationEndShown: (state, action: PayloadAction<string | null>) => {
			state.conversationEndShown = action.payload;
		},
		storyTabChosen: (state, action: PayloadAction<{ tableId: string; tab: StoryTab }>) => {
			state.storyTabByTable[action.payload.tableId] = action.payload.tab;
		},
		/** Every change of what is written, whatever it is. */
		draftChanged: (state, action: PayloadAction<DraftKey & Pick<Draft, "blocks" | "removed">>) => {
			const draft = draftOf(state, action.payload);
			draft.blocks = action.payload.blocks;
			draft.removed = action.payload.removed;
			if (!hasWrittenText(draft.blocks, draft.removed)) draft.warned = [];
			clearFailure(draft);
		},
		/** "Responder": this answer takes the place of any other in the same composer. */
		replyStarted: (
			state,
			{ payload }: PayloadAction<DraftKey & { reply: DraftReply; reader: ReplyReader }>,
		) => {
			changeReply(state, payload, (now) => startReply(now, payload.reply, payload.reader));
		},
		replyCancelled: (state, { payload }: PayloadAction<DraftKey>) => {
			changeReply(state, payload, cancelReply);
		},
		sendStarted: (
			state,
			action: PayloadAction<DraftKey & { cmdId: string; signature: string }>,
		) => {
			const draft = draftOf(state, action.payload);
			draft.pending = { cmdId: action.payload.cmdId, signature: action.payload.signature };
			draft.sendState = "sending";
			delete draft.refusedRevision;
		},
		/** The answers below count only for the send still pending. */
		sendSucceeded: (
			state,
			action: PayloadAction<DraftKey & { cmdId: string; firstType?: TextBlockType }>,
		) => {
			const { tableId, channel, cmdId, firstType } = action.payload;
			if (draftOf(state, action.payload).pending?.cmdId !== cmdId) return;
			state.drafts[tableId]![channel] = { ...emptyDraft };
			// Only a player's two types are a choice to come back to.
			if (firstType === "action" || firstType === "speech") {
				state.firstTypeByTable[tableId] = firstType;
			}
		},
		/** Text and id stay, for "Tentar de novo". */
		sendFailed: (
			state,
			action: PayloadAction<
				DraftKey & { cmdId: string; refusedRevision?: number | null; replyRefused?: true }
			>,
		) => {
			const draft = draftOf(state, action.payload);
			if (draft.pending?.cmdId !== action.payload.cmdId) return;
			draft.sendState = "failed";
			if (action.payload.replyRefused) draft.replyRefused = true;
			if (action.payload.refusedRevision !== undefined) {
				draft.refusedRevision = action.payload.refusedRevision;
			}
		},
		/** The request for the next session reached the Conversa. */
		nextSessionAsked: (state, action: PayloadAction<ChapterClosing & { tableId: string }>) => {
			const { tableId, number, closedAt } = action.payload;
			state.askedNext[tableId] = { number, closedAt };
		},
		/** Takes the place of any other edit; EditButton decides whether that one may go. */
		editStarted: (
			state,
			action: PayloadAction<{
				tableId: string;
				seq: number;
				texts: string[];
				openedFrom?: EditOrigin;
			}>,
		) => {
			const { tableId, seq, texts, openedFrom = "pencil" } = action.payload;
			state.editing = {
				tableId,
				seq,
				original: texts,
				texts,
				pending: null,
				sendState: "idle",
				openedFrom,
				awaitsFocus: true,
			};
		},
		editFocused: ({ editing }) => {
			if (editing) editing.awaitsFocus = false;
		},
		/** One box changed: `index` counts the text blocks. */
		editChanged: ({ editing }, action: PayloadAction<{ index: number; text: string }>) => {
			if (!editing) return;
			editing.texts[action.payload.index] = action.payload.text;
			if (editing.sendState === "failed") editing.sendState = "idle";
			delete editing.failedWith;
			delete editing.refusedRevision;
		},
		editSending: ({ editing }, action: PayloadAction<{ cmdId: string; signature: string }>) => {
			if (!editing) return;
			editing.pending = action.payload;
			editing.sendState = "sending";
			delete editing.failedWith;
			delete editing.refusedRevision;
		},
		/** Text and id stay, for "Tentar de novo". Counts only for the save still pending. */
		editFailed: (
			{ editing },
			action: PayloadAction<{
				cmdId: string;
				code: ErrorCode | "network";
				refusedRevision?: number | null;
			}>,
		) => {
			if (editing?.pending?.cmdId !== action.payload.cmdId) return;
			editing.sendState = "failed";
			editing.failedWith = action.payload.code;
			if (action.payload.refusedRevision !== undefined) {
				editing.refusedRevision = action.payload.refusedRevision;
			}
		},
		/** Discarded, or saved: with a `cmdId`, only the edit that save belongs to. */
		editClosed: (state, action: PayloadAction<{ cmdId: string } | undefined>) => {
			if (action.payload && state.editing?.pending?.cmdId !== action.payload.cmdId) return;
			state.editing = null;
		},
	},
	extraReducers: (builder) => {
		/**
		 * T-02-15-02: once the seat is not this device's, nothing written with it stays here, a
		 * whisper and its recipients above all. A table that is not found keeps the drafts.
		 */
		builder.addCase(tableRefused, (state, action) => {
			const { tableId, code } = action.payload;
			if (code !== "seat_moved" && code !== "not_member") return;
			for (const byTable of [state.drafts, state.recipients, state.askedNext]) {
				for (const id of Object.keys(byTable)) {
					if (sameTableId(id, tableId)) delete byTable[id];
				}
			}
			if (state.editing && sameTableId(state.editing.tableId, tableId)) state.editing = null;
		});
	},
});

export const {
	recipientsChosen,
	tabChosen,
	conversationEndShown,
	storyTabChosen,
	draftChanged,
	replyStarted,
	replyCancelled,
	sendStarted,
	sendSucceeded,
	sendFailed,
	nextSessionAsked,
	editStarted,
	editFocused,
	editChanged,
	editSending,
	editFailed,
	editClosed,
} = composerSlice.actions;
export const composerReducer = composerSlice.reducer;
