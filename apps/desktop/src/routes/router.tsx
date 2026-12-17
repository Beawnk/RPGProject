import { createHashRouter } from "react-router";
import { CreateScreen } from "./CreateScreen";
import { JoinScreen } from "./JoinScreen";
import { StartGate } from "./StartGate";
import { TableScreen } from "./TableScreen";
import { TablesScreen } from "./TablesScreen";

/** Hash routing: works the same served by the Worker, by Vite and inside Tauri. */
export const router = createHashRouter([
	{ path: "/", Component: StartGate },
	{ path: "/criar", Component: CreateScreen },
	{ path: "/entrar", Component: JoinScreen },
	{ path: "/entrar/:code", Component: JoinScreen },
	{ path: "/mesas", Component: TablesScreen },
	{ path: "/mesa/:tableId", Component: TableScreen },
]);
