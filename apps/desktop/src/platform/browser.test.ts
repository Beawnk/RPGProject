import { describe, expect, it } from "vitest";
import { browserPlatform, tokenKey } from "./browser";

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
