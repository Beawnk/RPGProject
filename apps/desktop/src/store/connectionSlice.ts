import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

/** Live connection of the open table (UI-SPEC "Estados de conexão"). */
export type ConnectionStatus = "connecting" | "open" | "reconnecting" | "failed";

export interface ConnectionState {
	status: ConnectionStatus;
	/** When the current drop started (kept across retries); null while connected. */
	lostAt: number | null;
	/** When the socket reopened after a drop; the first open of a table never sets it. */
	reconnectedAt: number | null;
	/**
	 * When the latest drop started. Unlike lostAt, "Tentar agora" never moves it, and it stays
	 * after the reopen, so the band can tell a drop shorter than RECONNECT_GRACE_MS (never shown)
	 * from a real one.
	 */
	droppedAt: number | null;
}

const initialState: ConnectionState = {
	status: "connecting",
	lostAt: null,
	reconnectedAt: null,
	droppedAt: null,
};

const connectionSlice = createSlice({
	name: "connection",
	initialState,
	reducers: {
		/** Sets the status as is; "connecting" (a table starting to connect) clears the timestamps. */
		connectionChanged: (state, action: PayloadAction<ConnectionStatus>) => {
			state.status = action.payload;
			if (action.payload === "connecting") {
				state.lostAt = null;
				state.reconnectedAt = null;
				state.droppedAt = null;
			}
		},
		/** The socket opened: after a drop this is a reconnection ("Conectado de novo."). */
		connectionOpened: (state, action: PayloadAction<number>) => {
			if (state.lostAt !== null) state.reconnectedAt = action.payload;
			state.status = "open";
			state.lostAt = null;
		},
		/** The socket closed or an attempt failed; the first failure of a drop sets lostAt and droppedAt. */
		connectionLost: (state, action: PayloadAction<number>) => {
			if (state.status !== "failed") state.status = "reconnecting";
			if (state.lostAt === null) state.droppedAt = action.payload;
			state.lostAt ??= action.payload;
			state.reconnectedAt = null;
		},
		/** "Tentar agora": a fresh attempt, so the 30 s count starts again (droppedAt stays). */
		retryRequested: (state, action: PayloadAction<number>) => {
			if (state.status === "open") return;
			state.status = "reconnecting";
			state.lostAt = action.payload;
		},
	},
});

export const { connectionChanged, connectionOpened, connectionLost, retryRequested } =
	connectionSlice.actions;
export const connectionReducer = connectionSlice.reducer;
