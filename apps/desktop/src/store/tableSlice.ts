import { createAsyncThunk, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import {
	advanceCursor,
	applyCatchUp,
	applyChapters,
	applySnapshot,
	beginReload,
	emptyFeedState,
	isLateSnapshot,
	isNewerRevision,
	receiveEvents,
	type CatchUpPage,
	type ChapterList,
	type FeedState,
	type Seat,
	type SeatList,
	type Snapshot,
	type TableEvent,
} from "@rpg/core";
import { ApiError, getSnapshot, openChapter } from "@/services/api";
import { markOpened } from "@/services/prefs";

export type TableStatus = "idle" | "loading" | "ready" | "error";

export interface TableState {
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
	status: TableStatus;
	/** Why the table cannot be shown: a rejected openTable or tableRefused (cleared on success). */
	loadError: ApiError["code"] | null;
	/** D-14: seat ids with the table open right now (pushed by the room, never stored). */
	online: string[];
}

const initialState: TableState = {
	tableId: null,
	table: null,
	mySeatId: null,
	seats: [],
	seatsRevision: null,
	feed: emptyFeedState,
	feedOpening: 0,
	status: "idle",
	loadError: null,
	online: [],
};

/**
 * CR-51: true when `tableId` is the table this slice holds (ids compared without case, the
 * server's are lower case). Every answer and push for another table is dropped with this.
 */
function isCurrent(state: TableState, tableId: string): boolean {
	return state.tableId !== null && state.tableId.toLowerCase() === tableId.toLowerCase();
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
 * so a late snapshot never brings back an old name.
 */
function takeSeats(state: TableState, incoming: SeatList): void {
	if (!isNewerRevision(state.seatsRevision, incoming.revision)) return;
	state.seats = incoming.items;
	state.seatsRevision = incoming.revision;
}

/**
 * D4 (FEED-06): the GM opens the next session. The answer's list goes through the same revision
 * rule as the pushes. Rejects with the ApiError code; resolves with the session number.
 */
export const openNextChapter = createAsyncThunk<
	number,
	{ tableId: string; title: string; clientCmdId: string },
	{ rejectValue: ApiError["code"] }
>("table/openChapter", async ({ tableId, title, clientCmdId }, { dispatch, rejectWithValue }) => {
	try {
		const opened = await openChapter(tableId, { title, clientCmdId });
		dispatch(chaptersUpdated({ tableId, chapters: opened.chapters }));
		return opened.number;
	} catch (error) {
		return rejectWithValue(error instanceof ApiError ? error.code : "internal");
	}
});

const tableSlice = createSlice({
	name: "table",
	initialState,
	reducers: {
		/**
		 * CR-51, CR-52: a snapshot of another table (a late answer) is dropped. For the table on
		 * screen, core applySnapshot places the events the socket pushed before it arrived. A late
		 * snapshot (isLateSnapshot) only counts for lists whose revision is newer.
		 */
		snapshotLoaded: (state, action: PayloadAction<Snapshot>) => {
			const { table, mySeatId, seats } = action.payload;
			if (state.tableId === null) state.tableId = table.id;
			else if (!isCurrent(state, table.id)) return;
			if (!isLateSnapshot(state.feed, action.payload)) {
				state.table = table;
				state.mySeatId = mySeatId;
			}
			takeSeats(state, seats);
			if (state.feed.syncedThrough === null) state.feedOpening += 1;
			state.feed = applySnapshot(state.feed, action.payload);
			state.status = "ready";
			state.loadError = null;
		},
		eventsReceived: (state, action: PayloadAction<{ tableId: string; events: TableEvent[] }>) => {
			if (!isCurrent(state, action.payload.tableId)) return;
			state.feed = receiveEvents(state.feed, action.payload.events);
		},
		/**
		 * FEED-08, Phase 2 D-27: a page of what was missed. Core applyCatchUp places it; both lists
		 * count only when their revision is newer than the one held.
		 */
		catchUpApplied: (state, action: PayloadAction<{ tableId: string; page: CatchUpPage }>) => {
			const { tableId, page } = action.payload;
			if (!isCurrent(state, tableId)) return;
			takeSeats(state, page.seats);
			state.feed = applyCatchUp(state.feed, page);
		},
		/** A live frame arrived in sync: the cursor follows it (`through`: its last seq). */
		syncAdvanced: (state, action: PayloadAction<{ tableId: string; through: number }>) => {
			if (!isCurrent(state, action.payload.tableId)) return;
			state.feed = advanceCursor(state.feed, action.payload.through);
		},
		/**
		 * Phase 2 D-33: the next snapshot replaces everything, whatever its headSeq and revisions
		 * (core beginReload). What is on screen stays until it arrives.
		 */
		feedReloadStarted: (state, action: PayloadAction<{ tableId: string }>) => {
			if (!isCurrent(state, action.payload.tableId)) return;
			state.seatsRevision = null;
			state.feed = beginReload(state.feed);
		},
		/** T-02-05-04: the table refused this device while it was open; the screen shows why. */
		tableRefused: (state, action: PayloadAction<{ tableId: string; code: ApiError["code"] }>) => {
			if (!isCurrent(state, action.payload.tableId)) return;
			state.status = "error";
			state.loadError = action.payload.code;
		},
		/** FEED-06: a `chapters` push or a command answer; ordered by revision (core applyChapters). */
		chaptersUpdated: (state, action: PayloadAction<{ tableId: string; chapters: ChapterList }>) => {
			if (!isCurrent(state, action.payload.tableId)) return;
			state.feed = applyChapters(state.feed, action.payload.chapters);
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
				if (!isCurrent(state, action.meta.arg)) {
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
			});
	},
});

export const {
	snapshotLoaded,
	eventsReceived,
	catchUpApplied,
	syncAdvanced,
	feedReloadStarted,
	tableRefused,
	chaptersUpdated,
	seatsUpdated,
	presenceChanged,
} = tableSlice.actions;
export const tableReducer = tableSlice.reducer;
