/** Stores the device token. Browser: localStorage; installed app (plan 01-03): OS keyring. */
export interface TokenStore {
	get(): Promise<string | null>;
	set(token: string): Promise<void>;
	clear(): Promise<void>;
}

/** Everything that differs between the web version and the installed app. */
export interface Platform {
	kind: "tauri" | "browser";
	tokenStore: TokenStore;
	/** Prefix for /api requests: '' when the page is served by the server itself. */
	apiBase(): string;
	/** Host of the server this client talks to (scopes stored tokens and preferences). */
	serverHost(): string;
	/** Origin of the web version, used to build invite links. */
	webBaseUrl(): string;
}
