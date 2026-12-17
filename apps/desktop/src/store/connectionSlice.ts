import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

/** Live connection of the open table (UI-SPEC "Estados de conexão"). */
export type ConnectionStatus = "connecting" | "open" | "reconnecting" | "failed";

export interface ConnectionState {
	status: ConnectionStatus;
}

const initialState: ConnectionState = { status: "connecting" };

const connectionSlice = createSlice({
	name: "connection",
	initialState,
	reducers: {
		connectionChanged: (state, action: PayloadAction<ConnectionStatus>) => {
			state.status = action.payload;
		},
	},
});

export const { connectionChanged } = connectionSlice.actions;
export const connectionReducer = connectionSlice.reducer;
