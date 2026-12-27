import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { RouterProvider } from "react-router/dom";
import "./index.css";
import { ignoreAnimationTurns } from "./features/ornaments/animationTurns";
import { installMotionPause } from "./features/ornaments/pauseMotion";
import { installFocusSource } from "./lib/focusSource";
import { platform } from "./platform";
import { router } from "./routes/router";
import { installUnauthorizedHandler, store } from "./store/store";

// ACCS-04: a device the server no longer knows goes back to S1 instead of looping on errors.
installUnauthorizedHandler(store, router);

// Phase 2.2 UI-SPEC "Estados": nobody pays for ornaments moving in a hidden or minimized window.
installMotionPause(platform);

installFocusSource();

const root = document.getElementById("root")!;
// Before React starts to listen: at rest, the ornaments cost the main thread nothing (criterion 5).
ignoreAnimationTurns(root, document.body);

createRoot(root).render(
	<StrictMode>
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>
	</StrictMode>,
);
