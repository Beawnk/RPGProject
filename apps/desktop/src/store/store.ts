import { configureStore } from "@reduxjs/toolkit";
import { setUnauthorizedHandler } from "@/services/api";
import { composerReducer } from "./composerSlice";
import { connectionReducer } from "./connectionSlice";
import { forgetDevice, identityReducer } from "./identitySlice";
import { preferencesReducer } from "./preferencesSlice";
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
			preferences: preferencesReducer,
		},
	});
}

export const store = makeStore();

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];

/** The part of the router the 401 handler needs (createHashRouter in the app, a memory router in tests). */
export interface UnauthorizedNavigator {
	state: { location: { pathname: string } };
	navigate: (to: string, options: { replace: boolean }) => unknown;
}

/** Screens that already work without a device (lazy registration): a 401 there keeps the person. */
const DEVICELESS_ROUTES = /^\/(entrar|criar)(\/|$)/;

/**
 * ACCS-04: a 401 forgets the device (token, last table, identity anonymous) and goes back to S1,
 * so a stale token never loops. On S2/S3 the person stays: the form registers a new device.
 * Installed once at startup (main.tsx) because the router is created after the store.
 */
export function installUnauthorizedHandler(target: AppStore, router: UnauthorizedNavigator): void {
	setUnauthorizedHandler(() => {
		void target.dispatch(forgetDevice());
		if (!DEVICELESS_ROUTES.test(router.state.location.pathname)) {
			void router.navigate("/", { replace: true });
		}
	});
}
