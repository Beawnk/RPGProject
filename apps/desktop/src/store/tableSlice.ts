import { createAsyncThunk, createSlice, type Dispatch, type PayloadAction } from "@reduxjs/toolkit";
import {
	advanceCursor,
	applyCatchUp,
	applyChapters,
	applyNewerPage,
	applyOlderPage,
	applySnapshot,
	beginReload,
	chapterLoaded,
	currentChapter,
	emptyFeedState,
	isNewerRevision,
	nothingRead,
	pageCursor,
	readThrough,
	receiveEvents,
	requestChapter,
	seqToRead,
	storyEndLoaded,
	storyMissing,
	takeServerCount,
	unreadLabel,
	unreadTotal,
	type CatchUpPage,
	type Channel,
	type ChapterList,
	type ConversationReading,
	type FeedPage,
	type FeedState,
	type PageDirection,
	type Seat,
	type SeatList,
	type Snapshot,
	type TableEvent,
} from "@rpg/core";
import {
	ApiError,
	getChapterPage,
	getConversationPage,
	getSnapshot,
	isFinalRefusal,
	openChapter,
} from "@/services/api";
import { withDistinctNames } from "@/lib/distinctNames";
import { sameTableId } from "@/lib/sameTableId";
import { markOpened } from "@/services/prefs";

export type TableStatus = "idle" | "loading" | "ready" | "error";

/** One side of a window: nothing going on, its page on the way, or waiting for "Tentar de novo". */
export type PageStatus = "idle" | "loading" | "failed";

/**
 * `conversationCursor` and `unreadBase` (core unread.ts): how far this person has read the
 * Conversa, and the server's last count of what they have not.
 */
export interface TableState extends ConversationReading {
	tableId: string | null;
	table: Snapshot["table"] | null;
	mySeatId: string | null;
	/** Every seat of the table (inactive ones too), as of `seatsRevision`. */
	seats: Seat[];
	/** The room's revision of `seats` (null until a list arrived). */
	seatsRevision: number | null;
	/** Phase 2 D-13: chapters, the two windows and what still waits. Core sync.ts owns its rules. */
	feed: FeedState;
	/**
	 * How many times the feed was loaded from nothing: the first opening and each reload of Phase 2
	 * D-33. The lists go back to their end when it changes.
	 */
	feedOpening: number;
	/** How many times the story alone went to its end by loading it (loadStoryEnd). */
	storyOpening: number;
	/** The showChapter in flight for the session on screen; the answer of any other is dropped. */
	storyRequest: string | null;
	/** "story": the session on screen could not be loaded. */
	feedError: "story" | null;
	/** UI-SPEC "Paginação": the pages next to each window. The Conversa always reaches its end. */
	paging: {
		story: { older: PageStatus; newer: PageStatus };
		conversation: { older: PageStatus };
	};
	/** The loadPage in flight for each side; the answer of any other is dropped. */
	pageRequests: Partial<Record<PageSide, string>>;
	/** "Ir para o fim" with the end not loaded: the loadStoryEnd in flight, or that it failed. */
	storyEnd: { status: PageStatus; request: string | null };
	status: TableStatus;
	/** Why the table cannot be shown: a rejected openTable or tableRefused (cleared on success). */
	loadError: ApiError["code"] | null;
	/** Set by tableRefused: from then on nothing of this table comes in, until it is opened again. */
	refused: boolean;
	/** D-14: seat ids with the table open right now (pushed by the room, never stored). */
	online: string[];
}

type PageSide = `${Channel}.${PageDirection}`;

const initialState: TableState = {
	tableId: null,
	table: null,
	mySeatId: null,
	seats: [],
	seatsRevision: null,
	feed: emptyFeedState,
	feedOpening: 0,
	storyOpening: 0,
	storyRequest: null,
	feedError: null,
	paging: { story: { older: "idle", newer: "idle" }, conversation: { older: "idle" } },
	pageRequests: {},
	storyEnd: { status: "idle", request: null },
	status: "idle",
	loadError: null,
	refused: false,
	online: [],
	...nothingRead,
};

/**
 * CR-51: true when `tableId` is the table this slice holds. Every answer and push for another
 * table is dropped with this, and so is a late one for a table that refused this device: it was
 * read with a seat that is not here any more (T-02-15-02).
 */
function isCurrent(state: TableState, tableId: string): boolean {
	return !state.refused && state.tableId !== null && sameTableId(state.tableId, tableId);
}

/** Where one side of a window stands; without a `request`, nothing is awaited for it any more. */
function setPage(
	state: TableState,
	channel: Channel,
	direction: PageDirection,
	status: PageStatus,
	request?: string,
): void {
	const sides: { older: PageStatus; newer?: PageStatus } = state.paging[channel];
	sides[direction] = status;
	if (request === undefined) delete state.pageRequests[`${channel}.${direction}`];
	else state.pageRequests[`${channel}.${direction}`] = request;
}

/** Whether the session on screen is the one the table is on (none, while nothing arrived). */
function onCurrentChapter({ chapters, viewedChapter }: FeedState): boolean {
	return viewedChapter === (currentChapter(chapters)?.number ?? null);
}

/** Without a `request`, no last page is awaited any more. */
function setStoryEnd(state: TableState, status: PageStatus, request: string | null = null): void {
	state.storyEnd = { status, request };
}

/**
 * Every change of the feed goes through here: a request (or its failure) is about the session on
 * screen while its messages are missing, and means nothing after that. In the same way, a page (or
 * its failure) is about the window it was asked for: once that window starts or ends somewhere
 * else, the page would leave a gap, so it is dropped. The last page ("Ir para o fim") takes the
 * place of whatever window its session has, so it is dropped only when the session changes or loses
 * its window; and there is nothing left to try again once the window reaches the end by itself.
 */
function takeFeed(state: TableState, feed: FeedState): void {
	const sameChapter = feed.viewedChapter === state.feed.viewedChapter;
	if (!sameChapter || !storyMissing(feed)) {
		state.storyRequest = null;
		state.feedError = null;
	}
	const { story, conversation } = state.feed;
	if (!sameChapter || feed.story?.beforeCursor !== story?.beforeCursor) {
		setPage(state, "story", "older", "idle");
	}
	if (!sameChapter || feed.story?.afterCursor !== story?.afterCursor) {
		setPage(state, "story", "newer", "idle");
	}
	if (feed.conversation?.beforeCursor !== conversation?.beforeCursor) {
		setPage(state, "conversation", "older", "idle");
	}
	const { status } = state.storyEnd;
	if (!sameChapter || feed.story === null || (status === "failed" && !feed.story.hasMoreAfter)) {
		setStoryEnd(state, "idle");
	}
	state.feed = feed;
}

/** Copies the two fields only: core answers the whole state it was given when nothing changed. */
function takeReading(
	state: TableState,
	{ conversationCursor, unreadBase }: ConversationReading,
): void {
	state.conversationCursor = conversationCursor;
	state.unreadBase = unreadBase;
}

/** The session whose messages still have to be asked for: on screen, not loaded, not requested. */
export function unrequestedStory({ feed, storyRequest }: TableState): number | null {
	return storyMissing(feed) && storyRequest === null ? feed.viewedChapter : null;
}

/**
 * How many times the list of a channel was opened again at its end: with everything else, or the
 * story by itself. The Conversa never moves because the story did.
 */
export function listOpening({ feedOpening, storyOpening }: TableState, channel: Channel): number {
	return channel === "story" ? feedOpening + storyOpening : feedOpening;
}

/** The pill of the Conversa: "1" to "9", "9+", or null when there is nothing new. */
export function conversationUnreadLabel(table: TableState): string | null {
	const { feed, mySeatId, conversationCursor: cursor, unreadBase: base } = table;
	if (mySeatId === null || cursor === null || base === null) return null;
	const events = feed.conversation?.events ?? [];
	return unreadLabel(unreadTotal({ base, events, cursor, viewerId: mySeatId }));
}

/** What to mark as read when the end of this table's Conversa is seen (core seqToRead). */
export function conversationToRead(table: TableState, tableId: string): number | null {
	if (table.mySeatId === null || !isCurrent(table, tableId)) return null;
	return seqToRead(table.feed, table, table.mySeatId);
}

/**
 * For a request of this table that failed: a final refusal ends the table here, as the same one
 * on the connection does (Phase 2 D-22). Any other failure stays with whoever made the request.
 */
export function reportRefusal(tableId: string, error: unknown) {
	return (dispatch: Dispatch): void => {
		if (!(error instanceof ApiError) || !isFinalRefusal(error.code)) return;
		dispatch(tableRefused({ tableId, code: error.code }));
	};
}

/** D-13: reads the table's snapshot, then remembers this table as the last one opened. */
export const openTable = createAsyncThunk<
	void,
	string,
	{ rejectValue: ApiError["code"]; state: { table: TableState } }
>("table/open", async (tableId, { dispatch, getState, rejectWithValue }) => {
	let snapshot: Snapshot;
	try {
		snapshot = await getSnapshot(tableId);
	} catch (error) {
		dispatch(reportRefusal(tableId, error));
		return rejectWithValue(error instanceof ApiError ? error.code : "internal");
	}
	dispatch(snapshotLoaded(snapshot));
	// CR-51: a late answer for a table the person already left is not "the last table".
	if (!isCurrent(getState().table, tableId)) return;
	// WR-55: remembering the table is best effort; a storage failure never fails the open.
	try {
		markOpened(snapshot.table.id, Date.now());
	} catch {
		// localStorage full or blocked: the app just will not reopen this table at start.
	}
});

/**
 * Phase 2 D-35: keeps an incoming seat list only when its revision is higher than the one held,
 * so a late snapshot never brings back an old name. Repeated names are numbered here, once, so
 * "Ana (2)" is the same person in every part of the screen (WR-04).
 */
function takeSeats(state: TableState, incoming: SeatList): void {
	if (!isNewerRevision(state.seatsRevision, incoming.revision)) return;
	state.seats = withDistinctNames(incoming.items);
	state.seatsRevision = incoming.revision;
}

/**
 * FEED-06, Phase 2 D-13: puts a session on screen and reads it, a closed one from its beginning
 * and the open one from its end (core requestChapter decides). Also how a session whose messages
 * are missing gets them. Only the answer of the last request counts, and only while that session
 * is on screen. A failure is not repeated by itself: `feedError` asks the person.
 */
export const showChapter = createAsyncThunk<
	FeedPage,
	{ tableId: string; number: number },
	{ rejectValue: ApiError["code"]; state: { table: TableState } }
>(
	"table/showChapter",
	async ({ tableId, number }, { getState, rejectWithValue }) => {
		const from = getState().table.feed.openedFrom === "start" ? "start" : undefined;
		try {
			return await getChapterPage(tableId, number, { from });
		} catch (error) {
			return rejectWithValue(error instanceof ApiError ? error.code : "internal");
		}
	},
	{
		condition: ({ tableId, number }, { getState }) => {
			const { table } = getState();
			return (
				isCurrent(table, tableId) && table.feed.chapters.some((item) => item.number === number)
			);
		},
	},
);

/**
 * IN-02: goes to the end of a session that was reread from its beginning and then reopened, when
 * the messages on screen stop before it. For whoever just reopened it or wrote in it: they have to
 * see what comes now. Somebody only reading stays where they are (Phase 2 D-13).
 */
export const showChapterEnd = createAsyncThunk<
	void,
	{ tableId: string; number: number },
	{ state: { table: TableState } }
>(
	"table/showChapterEnd",
	async (arg, { dispatch }) => {
		await dispatch(showChapter(arg));
	},
	{
		condition: ({ tableId, number }, { getState }) => {
			const { table } = getState();
			const { viewedChapter, story } = table.feed;
			return isCurrent(table, tableId) && viewedChapter === number && story?.hasMoreAfter === true;
		},
	},
);

type PageArg = {
	tableId: string;
	channel: Channel;
	/** The session of the window; null for the Conversa. */
	chapterNumber: number | null;
	direction: PageDirection;
};

/**
 * Phase 2 D-13, UI-SPEC "Paginação": the messages right before or after a window on screen.
 * Asks nothing when there is nothing to ask (core pageCursor) or while that side already waits for an
 * answer. Like showChapter, a failure is not repeated by itself.
 */
export const loadPage = createAsyncThunk<
	FeedPage,
	PageArg,
	{ rejectValue: ApiError["code"]; state: { table: TableState } }
>(
	"table/loadPage",
	async ({ tableId, channel, chapterNumber, direction }, { getState, rejectWithValue }) => {
		const cursor = pageCursor(getState().table.feed, channel, chapterNumber, direction);
		if (cursor === null) return rejectWithValue("internal");
		try {
			// The Conversa is the window without a session.
			if (chapterNumber === null) return await getConversationPage(tableId, cursor);
			const query = direction === "older" ? { before: cursor } : { after: cursor };
			return await getChapterPage(tableId, chapterNumber, query);
		} catch (error) {
			return rejectWithValue(error instanceof ApiError ? error.code : "internal");
		}
	},
	{
		condition: ({ tableId, channel, chapterNumber, direction }, { getState }) => {
			const { table } = getState();
			return (
				isCurrent(table, tableId) &&
				table.pageRequests[`${channel}.${direction}`] === undefined &&
				pageCursor(table.feed, channel, chapterNumber, direction) !== null
			);
		},
	},
);

/**
 * Phase 2.1 "Ir para o fim" (UI-SPEC "Botão flutuante da lista"): the last page of the session on
 * screen, alone, when its window stops before the end. One request at a time (T-02.1-08-02). What
 * is on screen stays until the answer; `storyEndCancelled` gives up on it. A failure waits for the
 * person to ask again.
 */
export const loadStoryEnd = createAsyncThunk<
	FeedPage,
	{ tableId: string; number: number },
	{ rejectValue: ApiError["code"]; state: { table: TableState } }
>(
	"table/loadStoryEnd",
	async ({ tableId, number }, { rejectWithValue }) => {
		try {
			return await getChapterPage(tableId, number);
		} catch (error) {
			return rejectWithValue(error instanceof ApiError ? error.code : "internal");
		}
	},
	{
		condition: ({ tableId, number }, { getState }) => {
			const { table } = getState();
			const { viewedChapter, story } = table.feed;
			return (
				isCurrent(table, tableId) &&
				viewedChapter === number &&
				story?.hasMoreAfter === true &&
				table.storyEnd.status !== "loading"
			);
		},
	},
);

/**
 * D4 (FEED-06): the GM opens the next session. The answer's list goes through the same revision
 * rule as the pushes, and takes along whoever was on the current session; a GM who was rereading
 * an old one goes too, because they asked for it. Rejects with the ApiError code; resolves with
 * the session number.
 */
export const openNextChapter = createAsyncThunk<
	number,
	{ tableId: string; title: string; clientCmdId: string },
	{ rejectValue: ApiError["code"]; state: { table: TableState } }
>(
	"table/openChapter",
	async ({ tableId, title, clientCmdId }, { dispatch, getState, rejectWithValue }) => {
		try {
			const { number, chapters } = await openChapter(tableId, { title, clientCmdId });
			dispatch(chaptersUpdated({ tableId, chapters }));
			if (getState().table.feed.viewedChapter !== number) {
				void dispatch(showChapter({ tableId, number }));
			}
			return number;
		} catch (error) {
			return rejectWithValue(error instanceof ApiError ? error.code : "internal");
		}
	},
);

const tableSlice = createSlice({
	name: "table",
	initialState,
	reducers: {
		/**
		 * CR-51, CR-52: a snapshot of another table (a late answer) is dropped. For the table on
		 * screen, core applySnapshot places the events the socket pushed before it arrived. Once the
		 * feed has a cursor, a snapshot only counts for lists whose revision is newer (WR-01).
		 */
		snapshotLoaded: (state, action: PayloadAction<Snapshot>) => {
			const { table, mySeatId, seats } = action.payload;
			if (state.tableId === null) state.tableId = table.id;
			else if (!isCurrent(state, table.id)) return;
			if (state.feed.syncedThrough === null) {
				// A cursor belongs to one seat: another one starts from what the server says.
				if (state.mySeatId !== mySeatId) Object.assign(state, nothingRead);
				state.table = table;
				state.mySeatId = mySeatId;
				takeReading(state, takeServerCount(state, action.payload));
				state.feedOpening += 1;
				// A page still on its way was read before this: its messages may have been edited since,
				// and nothing would say so (FEED-05). It is asked for again.
				setPage(state, "story", "older", "idle");
				setPage(state, "story", "newer", "idle");
				setPage(state, "conversation", "older", "idle");
				setStoryEnd(state, "idle");
			}
			takeSeats(state, seats);
			takeFeed(state, applySnapshot(state.feed, action.payload));
			state.status = "ready";
			state.loadError = null;
		},
		eventsReceived: (state, action: PayloadAction<{ tableId: string; events: TableEvent[] }>) => {
			if (!isCurrent(state, action.payload.tableId)) return;
			takeFeed(state, receiveEvents(state.feed, action.payload.events));
		},
		/**
		 * FEED-08, Phase 2 D-27: a page of what was missed. Core applyCatchUp places it; both lists
		 * count only when their revision is newer than the one held. The table answered and is loaded,
		 * so a failed openTable of a return visit, before or after it, does not matter (WR-02).
		 */
		catchUpApplied: (state, action: PayloadAction<{ tableId: string; page: CatchUpPage }>) => {
			const { tableId, page } = action.payload;
			if (!isCurrent(state, tableId)) return;
			takeSeats(state, page.seats);
			takeFeed(state, applyCatchUp(state.feed, page));
			if (state.feed.syncedThrough !== null) {
				takeReading(state, takeServerCount(state, page));
				state.status = "ready";
				state.loadError = null;
			}
		},
		/** A live frame arrived in sync: the cursor follows it (`through`: its last seq). */
		syncAdvanced: (state, action: PayloadAction<{ tableId: string; through: number }>) => {
			if (!isCurrent(state, action.payload.tableId)) return;
			takeFeed(state, advanceCursor(state.feed, action.payload.through));
		},
		/**
		 * Phase 2 D-33: the next snapshot replaces everything, whatever its headSeq and revisions
		 * (core beginReload). What is on screen stays until it arrives.
		 */
		feedReloadStarted: (state, action: PayloadAction<{ tableId: string }>) => {
			if (!isCurrent(state, action.payload.tableId)) return;
			state.seatsRevision = null;
			takeFeed(state, beginReload(state.feed));
		},
		/** The reader scrolled, or left the list: the last page, if it still comes, changes nothing. */
		storyEndCancelled: (state) => {
			if (state.storyEnd.status !== "idle") setStoryEnd(state, "idle");
		},
		/** FEED-03 (Phase 2 D-06): the person saw the end of the Conversa; the pill goes away at once. */
		conversationRead: (state, action: PayloadAction<{ tableId: string; seq: number }>) => {
			if (!isCurrent(state, action.payload.tableId)) return;
			takeReading(state, readThrough(state, action.payload.seq));
		},
		/**
		 * T-02-05-04: the table refused this device; the screen shows why. Nothing the seat could read
		 * stays (T-02-15-02), only the table's own name, which that explanation uses.
		 */
		tableRefused: (state, action: PayloadAction<{ tableId: string; code: ApiError["code"] }>) => {
			if (!isCurrent(state, action.payload.tableId)) return;
			const { tableId, table } = state;
			Object.assign(state, initialState, {
				tableId,
				table,
				status: "error",
				loadError: action.payload.code,
				refused: true,
			});
		},
		/** FEED-06: a `chapters` push or a command answer; ordered by revision (core applyChapters). */
		chaptersUpdated: (state, action: PayloadAction<{ tableId: string; chapters: ChapterList }>) => {
			if (!isCurrent(state, action.payload.tableId)) return;
			takeFeed(state, applyChapters(state.feed, action.payload.chapters));
		},
		/** A `seats` push (join, rename); ordered by revision (takeSeats). */
		seatsUpdated: (state, action: PayloadAction<{ tableId: string; seats: SeatList }>) => {
			if (!isCurrent(state, action.payload.tableId)) return;
			takeSeats(state, action.payload.seats);
		},
		presenceChanged: (state, action: PayloadAction<{ tableId: string; online: string[] }>) => {
			if (!isCurrent(state, action.payload.tableId)) return;
			state.online = action.payload.online;
		},
	},
	extraReducers: (builder) => {
		builder
			.addCase(openTable.pending, (state, action) => {
				// Phase 2 D-13: whoever left the table on an old session comes back to the current one,
				// at its end, so nothing of that reading is kept, even if they went to the end of it.
				if (
					!isCurrent(state, action.meta.arg) ||
					state.feed.openedFrom === "start" ||
					!onCurrentChapter(state.feed)
				) {
					Object.assign(state, initialState);
					// CR-52: the table being opened is known right away, so socket pushes that
					// arrive before the first snapshot are merged instead of thrown away.
					state.tableId = action.meta.arg;
				}
				state.status = "loading";
				state.loadError = null;
			})
			.addCase(openTable.rejected, (state, action) => {
				// CR-51: a failure for a table the person already left changes nothing here.
				if (!isCurrent(state, action.meta.arg)) return;
				// WR-55: the socket already loaded this table; a failed duplicate read keeps it.
				if (state.status === "ready") return;
				state.status = "error";
				state.loadError = action.payload ?? "internal";
			})
			.addCase(showChapter.pending, (state, action) => {
				takeFeed(state, requestChapter(state.feed, action.meta.arg.number));
				state.storyRequest = action.meta.requestId;
				state.feedError = null;
			})
			.addCase(showChapter.fulfilled, (state, action) => {
				if (state.storyRequest !== action.meta.requestId) return;
				takeFeed(state, chapterLoaded(state.feed, action.meta.arg.number, action.payload));
			})
			.addCase(showChapter.rejected, (state, action) => {
				if (state.storyRequest !== action.meta.requestId) return;
				state.storyRequest = null;
				state.feedError = "story";
			})
			.addCase(loadPage.pending, (state, action) => {
				const { channel, direction } = action.meta.arg;
				setPage(state, channel, direction, "loading", action.meta.requestId);
			})
			.addCase(loadPage.fulfilled, (state, action) => {
				const { channel, chapterNumber, direction } = action.meta.arg;
				if (state.pageRequests[`${channel}.${direction}`] !== action.meta.requestId) return;
				setPage(state, channel, direction, "idle");
				takeFeed(
					state,
					direction === "older"
						? applyOlderPage(state.feed, channel, chapterNumber, action.payload)
						: applyNewerPage(state.feed, chapterNumber, action.payload),
				);
			})
			.addCase(loadPage.rejected, (state, action) => {
				const { channel, direction } = action.meta.arg;
				if (state.pageRequests[`${channel}.${direction}`] !== action.meta.requestId) return;
				setPage(state, channel, direction, "failed");
			})
			.addCase(loadStoryEnd.pending, (state, action) => {
				setStoryEnd(state, "loading", action.meta.requestId);
			})
			.addCase(loadStoryEnd.fulfilled, (state, action) => {
				if (state.storyEnd.request !== action.meta.requestId) return;
				setStoryEnd(state, "idle");
				takeFeed(state, storyEndLoaded(state.feed, action.meta.arg.number, action.payload));
				state.storyOpening += 1;
			})
			.addCase(loadStoryEnd.rejected, (state, action) => {
				if (state.storyEnd.request !== action.meta.requestId) return;
				setStoryEnd(state, "failed");
			});
	},
});

export const {
	snapshotLoaded,
	eventsReceived,
	catchUpApplied,
	syncAdvanced,
	feedReloadStarted,
	storyEndCancelled,
	conversationRead,
	tableRefused,
	chaptersUpdated,
	seatsUpdated,
	presenceChanged,
} = tableSlice.actions;
export const tableReducer = tableSlice.reducer;
