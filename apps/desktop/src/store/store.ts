import { configureStore } from "@reduxjs/toolkit";
import { composerReducer } from "./composerSlice";
import { connectionReducer } from "./connectionSlice";
import { identityReducer } from "./identitySlice";
import { tableReducer } from "./tableSlice";
import { tablesReducer } from "./tablesSlice";

/** D-02: thin store. Slices hold state; rules live in @rpg/core. */
export function makeStore() {
	return configureStore({
		reducer: {
			identity: identityReducer,
			table: tableReducer,
			tables: tablesReducer,
			connection: connectionReducer,
			composer: composerReducer,
		},
	});
}

export const store = makeStore();

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
