import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubWindowFocus } from "@/test/window";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));

const isMinimized = vi.fn<() => Promise<boolean>>();
const onResized = vi.fn<(handler: () => void) => Promise<() => void>>();
const getCurrentWindow = vi.fn(() => ({ isMinimized, onResized }));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow }));

const { tauriPlatform } = await import("./tauri");
/** The browser build loads this file too, and there the window API does not exist. */
const windowCallsOnLoad = getCurrentWindow.mock.calls.length;

describe("tauriPlatform (ACCS-04, T-03-04)", () => {
	beforeEach(() => invoke.mockReset());

	it("reads the token through token_get with a host-scoped account", async () => {
		invoke.mockResolvedValueOnce("token-xyz");
		expect(await tauriPlatform.tokenStore.get()).toBe("token-xyz");
		expect(invoke).toHaveBeenCalledWith("token_get", {
			account: `device-token@${tauriPlatform.serverHost()}`,
		});
	});

	it("passes the token to token_set and nothing else to token_clear", async () => {
		invoke.mockResolvedValue(undefined);
		await tauriPlatform.tokenStore.set("token-new");
		await tauriPlatform.tokenStore.clear();
		const account = `device-token@${tauriPlatform.serverHost()}`;
		expect(invoke).toHaveBeenNthCalledWith(1, "token_set", { account, token: "token-new" });
		expect(invoke).toHaveBeenNthCalledWith(2, "token_clear", { account });
	});

	it("stays same-origin in dev (Vite proxy)", () => {
		expect(import.meta.env.DEV).toBe(true);
		expect(tauriPlatform.apiBase()).toBe("");
		expect(tauriPlatform.serverHost()).toBe(location.host);
		expect(tauriPlatform.wsBase()).toBe(`ws://${location.host}`);
	});
});

describe("tauriPlatform.watchHidden (Phase 2.2 UI-SPEC, Estados)", () => {
	const unlisten = vi.fn();

	beforeEach(() => {
		unlisten.mockReset();
		isMinimized.mockReset().mockResolvedValue(false);
		onResized.mockReset().mockResolvedValue(unlisten);
	});
	afterEach(() => vi.restoreAllMocks());

	/** Lets every answer that is ready arrive. */
	const settle = () => new Promise((done) => setTimeout(done));

	/** The window tells that its size changed: this also happens when it is minimized or restored. */
	const resize = () => onResized.mock.calls[0]![0]();

	/** An `isMinimized` whose answer the test decides when to give. */
	function question() {
		let answer!: (minimized: boolean) => void;
		isMinimized.mockReturnValueOnce(new Promise((done) => (answer = done)));
		return (minimized: boolean) => answer(minimized);
	}

	/** Starts watching a normal window, with its first reports already dropped. */
	async function watch() {
		const onChange = vi.fn();
		const stop = tauriPlatform.watchHidden(onChange);
		await settle();
		expect(onChange).toHaveBeenLastCalledWith(false);
		onChange.mockClear();
		return { onChange, stop };
	}

	it("does not touch the window API when the file is loaded", () => {
		expect(windowCallsOnLoad).toBe(0);
	});

	it("reports a window that is minimized, and one that is restored", async () => {
		const { onChange, stop } = await watch();
		isMinimized.mockResolvedValue(true);
		resize();
		await settle();
		expect(onChange).toHaveBeenLastCalledWith(true);
		isMinimized.mockResolvedValue(false);
		resize();
		await settle();
		expect(onChange).toHaveBeenLastCalledWith(false);
		stop();
	});

	it("reports a window that is already minimized when the watch starts", async () => {
		isMinimized.mockResolvedValue(true);
		const onChange = vi.fn();
		const stop = tauriPlatform.watchHidden(onChange);
		await settle();
		expect(onChange).toHaveBeenLastCalledWith(true);
		stop();
	});

	it("is hidden while either the page or the window says so", async () => {
		const { onChange, stop } = await watch();
		stubWindowFocus(false, "hidden");
		expect(onChange).toHaveBeenLastCalledWith(true);
		isMinimized.mockResolvedValue(true);
		resize();
		await settle();
		stubWindowFocus(false, "visible");
		expect(onChange).toHaveBeenLastCalledWith(true);
		isMinimized.mockResolvedValue(false);
		resize();
		await settle();
		expect(onChange).toHaveBeenLastCalledWith(false);
		stop();
	});

	it("ignores an answer that arrives after the one of a later event", async () => {
		const { onChange, stop } = await watch();
		const minimized = question();
		const restored = question();
		resize();
		resize();
		restored(false);
		await settle();
		minimized(true);
		await settle();
		expect(onChange.mock.calls).toEqual([[false]]);
		stop();
	});

	it("takes a question without an answer as a window that is not minimized", async () => {
		const { onChange, stop } = await watch();
		isMinimized.mockResolvedValueOnce(true);
		resize();
		await settle();
		isMinimized.mockRejectedValueOnce(new Error("refused"));
		resize();
		await settle();
		expect(onChange.mock.calls).toEqual([[true], [false]]);
		stop();
	});

	it("keeps following the page when the window event is refused", async () => {
		onResized.mockRejectedValue(new Error("refused"));
		const { onChange, stop } = await watch();
		stubWindowFocus(false, "hidden");
		expect(onChange).toHaveBeenLastCalledWith(true);
		stop();
		await settle();
	});

	it("reports nothing after the cleanup, not even an answer on its way", async () => {
		const { onChange, stop } = await watch();
		const late = question();
		resize();
		stop();
		late(true);
		stubWindowFocus(false, "hidden");
		await settle();
		expect(onChange).not.toHaveBeenCalled();
		expect(unlisten).toHaveBeenCalledTimes(1);
	});

	it("stops listening even when the cleanup comes before the subscription", async () => {
		let subscribed!: (unlisten: () => void) => void;
		onResized.mockReturnValue(new Promise((done) => (subscribed = done)));
		const stop = tauriPlatform.watchHidden(vi.fn());
		stop();
		expect(unlisten).not.toHaveBeenCalled();
		subscribed(unlisten);
		await settle();
		expect(unlisten).toHaveBeenCalledTimes(1);
	});
});
