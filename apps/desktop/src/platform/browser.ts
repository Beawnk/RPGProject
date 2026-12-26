import type { Platform, TokenStore } from "./types";

/** Key includes the host so a dev token (localhost:8787) is never sent to production. */
export function tokenKey(host: string): string {
	return `rpg.deviceToken@${host}`;
}

const browserTokenStore: TokenStore = {
	async get() {
		return localStorage.getItem(tokenKey(location.host));
	},
	async set(token) {
		localStorage.setItem(tokenKey(location.host), token);
	},
	async clear() {
		localStorage.removeItem(tokenKey(location.host));
	},
};

/** Web version: always same-origin (the Worker in production, the Vite proxy in dev). */
export const browserPlatform: Platform = {
	kind: "browser",
	tokenStore: browserTokenStore,
	apiBase: () => "",
	serverHost: () => location.host,
	webBaseUrl: () => location.origin,
	wsBase: () => sameOriginWsBase(),
	watchHidden: watchPageHidden,
};

/** What the page itself knows; the installed app asks its window too. */
export function watchPageHidden(onChange: (hidden: boolean) => void): () => void {
	const report = () => onChange(document.visibilityState === "hidden");
	document.addEventListener("visibilitychange", report);
	report();
	return () => document.removeEventListener("visibilitychange", report);
}

/** ws:// or wss:// matching the page protocol, same host (the Worker, or the Vite proxy in dev). */
export function sameOriginWsBase(): string {
	return `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}`;
}
