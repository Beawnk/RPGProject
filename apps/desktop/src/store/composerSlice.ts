import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

/** D-08: the two kinds of message a player chooses between. */
export type PlayerMode = "action" | "speech";

export interface ComposerState {
	/** Last choice per table, kept only while the app is open (UI-SPEC, not persisted). */
	modeByTable: Record<string, PlayerMode>;
}

const initialState: ComposerState = { modeByTable: {} };

const composerSlice = createSlice({
	name: "composer",
	initialState,
	reducers: {
		modeChosen: (state, action: PayloadAction<{ tableId: string; mode: PlayerMode }>) => {
			state.modeByTable[action.payload.tableId] = action.payload.mode;
		},
	},
});

export const { modeChosen } = composerSlice.actions;
export const composerReducer = composerSlice.reducer;
