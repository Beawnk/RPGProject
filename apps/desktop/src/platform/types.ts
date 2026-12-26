/** Stores the device token. Browser: localStorage; installed app: OS keyring (Rust commands). */
export interface TokenStore {
	get(): Promise<string | null>;
	set(token: string): Promise<void>;
	clear(): Promise<void>;
}

/** Everything that differs between the web version and the installed app. */
export interface Platform {
	kind: "tauri" | "browser";
	tokenStore: TokenStore;
	/** Prefix for /api requests: '' when the page is served by the server itself (or the Vite proxy). */
	apiBase(): string;
	/** Host of the server this client talks to (scopes stored tokens and preferences). */
	serverHost(): string;
	/** Origin of the web version, used to build invite links. */
	webBaseUrl(): string;
	/** WebSocket origin (ws:// or wss:// + host) for the live table connection (plan 01-06). */
	wsBase(): string;
	/**
	 * Tells if nobody can see the window: its tab is hidden, or it is minimized. A visible window
	 * behind another one is not hidden. It reports the state of now and then each change, may repeat
	 * itself, and returns the cleanup.
	 */
	watchHidden(onChange: (hidden: boolean) => void): () => void;
}
