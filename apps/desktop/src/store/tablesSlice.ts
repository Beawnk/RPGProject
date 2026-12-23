import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import type { MovedTable, MyTable } from "@rpg/core";
import { getMyTables } from "@/services/api";

export type TablesStatus = "idle" | "loading" | "ready" | "error";

export interface TablesState {
	/** As the server lists them (most recent join first); S4 orders them with orderMyTables. */
	items: MyTable[];
	/** Phase 2 D-22: the ones whose seat went to another device, the newest move first. */
	moved: MovedTable[];
	status: TablesStatus;
}

const initialState: TablesState = { items: [], moved: [], status: "idle" };

/** D-06: GET /api/me/tables (S4 draws "loading" as Skeletons and "error" with a retry). */
export const loadMyTables = createAsyncThunk("tables/load", () => getMyTables());

const tablesSlice = createSlice({
	name: "tables",
	initialState,
	reducers: {},
	extraReducers: (builder) => {
		builder
			.addCase(loadMyTables.pending, (state) => {
				state.status = "loading";
			})
			.addCase(loadMyTables.fulfilled, (state, action) => {
				state.items = action.payload.tables;
				state.moved = action.payload.moved;
				state.status = "ready";
			})
			.addCase(loadMyTables.rejected, (state) => {
				state.status = "error";
			});
	},
});

export const tablesReducer = tablesSlice.reducer;
