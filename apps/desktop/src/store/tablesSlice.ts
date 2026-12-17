import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import type { MyTable } from "@rpg/core";
import { getMyTables } from "@/services/api";

export type TablesStatus = "idle" | "loading" | "ready" | "error";

export interface TablesState {
	/** As the server lists them (most recent join first); S4 orders them with orderMyTables. */
	items: MyTable[];
	status: TablesStatus;
}

const initialState: TablesState = { items: [], status: "idle" };

/** D-06: GET /api/me/tables (S4 draws "loading" as Skeletons and "error" with a retry). */
export const loadMyTables = createAsyncThunk("tables/load", async () => {
	const { tables } = await getMyTables();
	return tables;
});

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
				state.items = action.payload;
				state.status = "ready";
			})
			.addCase(loadMyTables.rejected, (state) => {
				state.status = "error";
			});
	},
});

export const tablesReducer = tablesSlice.reducer;
