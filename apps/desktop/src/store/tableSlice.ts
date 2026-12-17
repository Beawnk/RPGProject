import { createAsyncThunk, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { mergeEvents, type Seat, type Snapshot, type TableEvent } from "@rpg/core";
import { ApiError, getSnapshot } from "@/services/api";
import { markOpened } from "@/services/prefs";

export type TableStatus = "idle" | "loading" | "ready" | "error";

export interface TableState {
	tableId: string | null;
	table: Snapshot["table"] | null;
	mySeatId: string | null;
	seats: Seat[];
	events: TableEvent[];
	status: TableStatus;
	/** The ApiError code of the last rejected openTable (cleared on pending and on success). */
	loadError: ApiError["code"] | null;
	/** D-14: seat ids with the table open right now (pushed by the room, never stored). */
	online: string[];
}

const initialState: TableState = {
	tableId: null,
	table: null,
	mySeatId: null,
	seats: [],
	events: [],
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

/** D-11/D-13: reads the whole feed, then remembers this table as the last one opened. */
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

const tableSlice = createSlice({
	name: "table",
	initialState,
	reducers: {
		/**
		 * CR-51, CR-52: a snapshot of another table (a late answer) is dropped. For the table on
		 * screen, events pushed by the socket before it arrived are kept (merged by seq).
		 */
		snapshotLoaded: (state, action: PayloadAction<Snapshot>) => {
			const { table, mySeatId, seats, events } = action.payload;
			if (state.tableId === null) state.tableId = table.id;
			else if (!isCurrent(state, table.id)) return;
			state.table = table;
			state.mySeatId = mySeatId;
			state.seats = seats;
			state.events = mergeEvents(state.events, events);
			state.status = "ready";
			state.loadError = null;
		},
		eventsReceived: (state, action: PayloadAction<{ tableId: string; events: TableEvent[] }>) => {
			if (!isCurrent(state, action.payload.tableId)) return;
			state.events = mergeEvents(state.events, action.payload.events);
		},
		seatsUpdated: (state, action: PayloadAction<{ tableId: string; seats: Seat[] }>) => {
			if (!isCurrent(state, action.payload.tableId)) return;
			state.seats = action.payload.seats;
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

export const { snapshotLoaded, eventsReceived, seatsUpdated, presenceChanged } = tableSlice.actions;
export const tableReducer = tableSlice.reducer;
