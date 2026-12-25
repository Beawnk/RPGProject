import { createHashRouter, type RouteObject } from "react-router";
import { CreateScreen } from "./CreateScreen";
import { JoinRoute } from "./JoinScreen";
import { OutsideLayout } from "./OutsideLayout";
import { StartGate } from "./StartGate";
import { TableScreen } from "./TableScreen";
import { TablesScreen } from "./TablesScreen";

export const routes: RouteObject[] = [
	{
		// One layout for every screen outside the table, so they share one sky (Phase 2.2 D-09).
		Component: OutsideLayout,
		children: [
			{ path: "/", Component: StartGate },
			{ path: "/criar", Component: CreateScreen },
			{ path: "/entrar", Component: JoinRoute },
			{ path: "/entrar/:code", Component: JoinRoute },
			{ path: "/mesas", Component: TablesScreen },
		],
	},
	{ path: "/mesa/:tableId", Component: TableScreen },
];

/** Hash routing: works the same served by the Worker, by Vite and inside Tauri. */
export const router = createHashRouter(routes);
