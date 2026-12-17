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

/** D-11/D-13: reads the whole feed, then remembers this table as the last one opened. */
export const openTable = createAsyncThunk<void, string, { rejectValue: ApiError["code"] }>(
	"table/open",
	async (tableId, { dispatch, rejectWithValue }) => {
		try {
			const snapshot = await getSnapshot(tableId);
			dispatch(snapshotLoaded(snapshot));
			markOpened(snapshot.table.id, Date.now());
		} catch (error) {
			return rejectWithValue(error instanceof ApiError ? error.code : "internal");
		}
	},
);

const tableSlice = createSlice({
	name: "table",
	initialState,
	reducers: {
		snapshotLoaded: (state, action: PayloadAction<Snapshot>) => {
			const { table, mySeatId, seats, events } = action.payload;
			const sameTable = state.tableId === table.id;
			state.tableId = table.id;
			state.table = table;
			state.mySeatId = mySeatId;
			state.seats = seats;
			state.events = mergeEvents(sameTable ? state.events : [], events);
			state.status = "ready";
			state.loadError = null;
		},
		eventsReceived: (state, action: PayloadAction<TableEvent[]>) => {
			state.events = mergeEvents(state.events, action.payload);
		},
		seatsUpdated: (state, action: PayloadAction<Seat[]>) => {
			state.seats = action.payload;
		},
		presenceChanged: (state, action: PayloadAction<string[]>) => {
			state.online = action.payload;
		},
	},
	extraReducers: (builder) => {
		builder
			.addCase(openTable.pending, (state, action) => {
				if (state.tableId !== action.meta.arg) {
					Object.assign(state, initialState);
				}
				state.status = "loading";
				state.loadError = null;
			})
			.addCase(openTable.rejected, (state, action) => {
				state.status = "error";
				state.loadError = action.payload ?? "internal";
			});
	},
});

export const { snapshotLoaded, eventsReceived, seatsUpdated, presenceChanged } = tableSlice.actions;
export const tableReducer = tableSlice.reducer;
