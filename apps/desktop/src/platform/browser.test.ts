import { afterEach, describe, expect, it, vi } from "vitest";
import { stubWindowFocus } from "@/test/window";
import { browserPlatform, tokenKey } from "./browser";

describe("browserPlatform.wsBase", () => {
	it("uses the page host with ws:// on http and wss:// on https", () => {
		const expected = location.protocol === "https:" ? "wss:" : "ws:";
		expect(browserPlatform.wsBase()).toBe(`${expected}//${location.host}`);
	});
});

describe("browserPlatform.tokenStore (ACCS-04 web)", () => {
	it("returns the token that was set", async () => {
		await browserPlatform.tokenStore.set("token-abc");
		expect(await browserPlatform.tokenStore.get()).toBe("token-abc");
	});

	it("stores the token under a key that contains the server host", async () => {
		await browserPlatform.tokenStore.set("token-host");
		const key = tokenKey(location.host);
		expect(key).toContain(location.host);
		expect(localStorage.getItem(key)).toBe("token-host");
	});

	it("clear removes the token", async () => {
		await browserPlatform.tokenStore.set("token-gone");
		await browserPlatform.tokenStore.clear();
		expect(await browserPlatform.tokenStore.get()).toBeNull();
		expect(localStorage.getItem(tokenKey(location.host))).toBeNull();
	});
});

describe("browserPlatform.watchHidden (Phase 2.2 UI-SPEC, Estados)", () => {
	afterEach(() => vi.restoreAllMocks());

	/** Starts watching a visible tab, with its first report already dropped. */
	function watch() {
		const onChange = vi.fn();
		const stop = browserPlatform.watchHidden(onChange);
		onChange.mockClear();
		return { onChange, stop };
	}

	it("reports a tab that is hidden, and one that is shown again", () => {
		const { onChange, stop } = watch();
		stubWindowFocus(false, "hidden");
		expect(onChange.mock.calls).toEqual([[true]]);
		stubWindowFocus(true, "visible");
		expect(onChange.mock.calls).toEqual([[true], [false]]);
		stop();
	});

	it("reports nothing when a visible window only loses the focus", () => {
		const { onChange, stop } = watch();
		window.dispatchEvent(new Event("blur"));
		expect(onChange).not.toHaveBeenCalled();
		stop();
	});

	it("reports how the tab already is when the watch starts", () => {
		stubWindowFocus(false, "hidden");
		const onChange = vi.fn();
		browserPlatform.watchHidden(onChange)();
		expect(onChange.mock.calls).toEqual([[true]]);
	});

	it("reports nothing after the cleanup", () => {
		const { onChange, stop } = watch();
		stop();
		stubWindowFocus(false, "hidden");
		expect(onChange).not.toHaveBeenCalled();
	});
});
