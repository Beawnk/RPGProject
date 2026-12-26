import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { PRODUCTION_SERVER_URL } from "../config";
import { sameOriginWsBase, watchPageHidden } from "./browser";
import type { Platform, TokenStore } from "./types";

/**
 * `tauri dev` loads the page from the Vite dev server, which proxies /api to `wrangler dev`, so
 * dev stays same-origin. The installed app (origin http://tauri.localhost) talks to the
 * production Worker named in config.ts (D-21).
 */
const isDev = import.meta.env.DEV;

function serverHost(): string {
	return isDev ? location.host : new URL(PRODUCTION_SERVER_URL).host;
}

/** Keyring account includes the server host, so a dev token (localhost) never reaches production. */
function account(): string {
	return `device-token@${serverHost()}`;
}

const tauriTokenStore: TokenStore = {
	get: () => invoke<string | null>("token_get", { account: account() }),
	set: (token) => invoke<void>("token_set", { account: account(), token }),
	clear: () => invoke<void>("token_clear", { account: account() }),
};

/**
 * Windows does not tell the WebView that its window was minimized, and wry does not pass it on, so
 * `visibilitychange` alone may never come. Minimizing and restoring do change the window's size:
 * each time it changes, the window is asked. `core:default` already allows the question.
 * `getCurrentWindow` stays inside: the browser build loads this file too.
 */
function watchHidden(onChange: (hidden: boolean) => void): () => void {
	const appWindow = getCurrentWindow();
	let pageHidden = false;
	let minimized = false;
	let lastQuestion = 0;
	let stopped = false;

	const report = () => onChange(pageHidden || minimized);

	/** Answers may arrive out of order: only the one of the last question counts. */
	async function askWindow() {
		const question = ++lastQuestion;
		const answer = await appWindow.isMinimized().catch(() => false);
		if (stopped || question !== lastQuestion) return;
		minimized = answer;
		report();
	}

	const stopPage = watchPageHidden((hidden) => {
		pageHidden = hidden;
		report();
	});
	const subscription = appWindow.onResized(() => void askWindow());
	// Refused, the page's own event is still there.
	subscription.catch(() => {});
	void askWindow();

	return () => {
		stopped = true;
		stopPage();
		// The subscription may still be on its way.
		subscription.then((unlisten) => unlisten()).catch(() => {});
	};
}

export const tauriPlatform: Platform = {
	kind: "tauri",
	tokenStore: tauriTokenStore,
	apiBase: () => (isDev ? "" : PRODUCTION_SERVER_URL),
	serverHost,
	webBaseUrl: () => PRODUCTION_SERVER_URL,
	wsBase: () => (isDev ? sameOriginWsBase() : `wss://${new URL(PRODUCTION_SERVER_URL).host}`),
	watchHidden,
};
