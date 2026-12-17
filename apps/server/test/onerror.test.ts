import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/http/app";

afterEach(() => {
	vi.restoreAllMocks();
});

describe("onError (WR-05, T-01-06)", () => {
	it("answers a bare internal error and logs only the route pattern, method and error class", async () => {
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		const app = createApp();
		app.get("/api/tables/:tableId/boom", () => {
			throw new TypeError("segredo: K7M3QX token abc");
		});

		const response = await app.request("/api/tables/6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e/boom");
		expect(response.status).toBe(500);
		expect(await response.json()).toEqual({ error: "internal" });

		expect(log).toHaveBeenCalledTimes(1);
		const line = String(log.mock.calls[0]![0]);
		expect(JSON.parse(line)).toEqual({
			at: "onError",
			method: "GET",
			route: "/api/tables/:tableId/boom",
			name: "TypeError",
		});
		expect(line).not.toContain("segredo");
		expect(line).not.toContain("6f1c2a8e");
	});
});
