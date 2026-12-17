import { createHashRouter } from "react-router";
import { CreateScreen } from "./CreateScreen";
import { JoinRoute } from "./JoinScreen";
import { StartGate } from "./StartGate";
import { TableScreen } from "./TableScreen";
import { TablesScreen } from "./TablesScreen";

/** Hash routing: works the same served by the Worker, by Vite and inside Tauri. */
export const router = createHashRouter([
	{ path: "/", Component: StartGate },
	{ path: "/criar", Component: CreateScreen },
	{ path: "/entrar", Component: JoinRoute },
	{ path: "/entrar/:code", Component: JoinRoute },
	{ path: "/mesas", Component: TablesScreen },
	{ path: "/mesa/:tableId", Component: TableScreen },
]);
