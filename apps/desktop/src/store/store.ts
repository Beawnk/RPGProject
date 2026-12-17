import { configureStore } from "@reduxjs/toolkit";
import { connectionReducer } from "./connectionSlice";
import { identityReducer } from "./identitySlice";
import { tableReducer } from "./tableSlice";

/** D-02: thin store. Slices hold state; rules live in @rpg/core. */
export function makeStore() {
	return configureStore({
		reducer: { identity: identityReducer, table: tableReducer, connection: connectionReducer },
	});
}

export const store = makeStore();

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
