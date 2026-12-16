import { invoke } from "@tauri-apps/api/core";
import { PRODUCTION_SERVER_URL } from "../config";
import { sameOriginWsBase } from "./browser";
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

export const tauriPlatform: Platform = {
	kind: "tauri",
	tokenStore: tauriTokenStore,
	apiBase: () => (isDev ? "" : PRODUCTION_SERVER_URL),
	serverHost,
	webBaseUrl: () => PRODUCTION_SERVER_URL,
	wsBase: () => (isDev ? sameOriginWsBase() : `wss://${new URL(PRODUCTION_SERVER_URL).host}`),
};
