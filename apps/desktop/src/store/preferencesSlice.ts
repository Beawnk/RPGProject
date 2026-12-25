import { createSlice, type Dispatch, type PayloadAction } from "@reduxjs/toolkit";
import { getOrnaments, setOrnaments } from "@/services/prefs";

/** What this person chose for this device (Phase 2.2 D-06). Never sent to the server. */
export interface PreferencesState {
	ornaments: boolean;
}

const preferencesSlice = createSlice({
	name: "preferences",
	// A function: each store reads the device when it is created, which is before the first drawing.
	initialState: (): PreferencesState => ({ ornaments: getOrnaments() }),
	reducers: {
		ornamentsChanged: (state, action: PayloadAction<boolean>) => {
			state.ornaments = action.payload;
		},
	},
});

/** D-05: the screen changes at once, and the device remembers it afterwards. */
export const ornamentsChosen = (on: boolean) => (dispatch: Dispatch) => {
	dispatch(preferencesSlice.actions.ornamentsChanged(on));
	setOrnaments(on);
};

export const preferencesReducer = preferencesSlice.reducer;
