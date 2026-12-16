import { describe, expect, it } from "vitest";
import { call } from "./helpers";

function preflight(origin: string): Promise<Response> {
	return call("/api/devices", {
		method: "OPTIONS",
		headers: {
			Origin: origin,
			"Access-Control-Request-Method": "POST",
			"Access-Control-Request-Headers": "authorization, content-type",
		},
	});
}

describe("CORS on /api/* (PLAT-03, T-03-02)", () => {
	it("answers a preflight from the installed app's origin", async () => {
		const response = await preflight("http://tauri.localhost");
		expect(response.status).toBe(204);
		expect(response.headers.get("access-control-allow-origin")).toBe("http://tauri.localhost");
		const allowHeaders = (response.headers.get("access-control-allow-headers") ?? "").toLowerCase();
		expect(allowHeaders).toContain("authorization");
		expect(allowHeaders).toContain("content-type");
		expect(response.headers.get("access-control-allow-credentials")).toBeNull();
	});

	it("gives no allow-origin header to any other origin", async () => {
		const response = await preflight("https://evil.example");
		expect(response.headers.get("access-control-allow-origin")).toBeNull();
	});

	it("keeps the allow-origin header on an auth failure, so the app can read the 401", async () => {
		const response = await call("/api/devices/me", {
			headers: { Origin: "http://tauri.localhost" },
		});
		expect(response.status).toBe(401);
		expect(response.headers.get("access-control-allow-origin")).toBe("http://tauri.localhost");
	});
});
