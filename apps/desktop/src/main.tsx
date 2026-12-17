import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { RouterProvider } from "react-router/dom";
import "./index.css";
import { router } from "./routes/router";
import { installUnauthorizedHandler, store } from "./store/store";

// ACCS-04: a device the server no longer knows goes back to S1 instead of looping on errors.
installUnauthorizedHandler(store, router);

createRoot(document.getElementById("root")!).render(
	<StrictMode>
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>
	</StrictMode>,
);
