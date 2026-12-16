import { createHashRouter } from "react-router";
import { CreateScreen } from "./CreateScreen";
import { StartGate } from "./StartGate";
import { TableScreen } from "./TableScreen";

/** Hash routing: works the same served by the Worker, by Vite and inside Tauri. */
export const router = createHashRouter([
	{ path: "/", Component: StartGate },
	{ path: "/criar", Component: CreateScreen },
	{ path: "/mesa/:tableId", Component: TableScreen },
]);
