import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));

const { tauriPlatform } = await import("./tauri");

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
