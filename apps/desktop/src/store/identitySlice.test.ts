import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tokenKey } from "@/platform/browser";
import { ensureDevice, loadIdentity } from "./identitySlice";
import { makeStore } from "./store";

function json(status: number, body: unknown): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}

const urlOf = (input: RequestInfo | URL) =>
	typeof input === "string" ? input : input instanceof URL ? input.href : input.url;

beforeEach(() => {
	localStorage.setItem(tokenKey(location.host), "stored-token");
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe("loadIdentity after a check with no answer (WR-53)", () => {
	it("asks again on the next screen while the identity is still unknown", async () => {
		const store = makeStore();
		const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("offline"));

		await store.dispatch(loadIdentity());
		expect(store.getState().identity).toMatchObject({ status: "unknown", checked: true });

		fetch.mockResolvedValueOnce(json(200, { deviceId: "dev-bea", displayName: "Bea" }));
		await store.dispatch(loadIdentity());
		expect(store.getState().identity).toMatchObject({ status: "ready", displayName: "Bea" });

		// Known now: no third request.
		await store.dispatch(loadIdentity());
		expect(fetch).toHaveBeenCalledTimes(2);
	});
});

describe("ensureDevice with a device the form did not know about (WR-53)", () => {
	it("renames the device to the name the person typed", async () => {
		const store = makeStore();
		const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			if (urlOf(input).endsWith("/api/devices/me") && init?.method === "PATCH") {
				const { displayName } = JSON.parse(String(init.body)) as { displayName: string };
				return json(200, { deviceId: "dev-bea", displayName });
			}
			return json(200, { deviceId: "dev-bea", displayName: "Nome antigo" });
		});

		const identity = await store.dispatch(ensureDevice("  Bea  ")).unwrap();

		expect(identity).toEqual({ deviceId: "dev-bea", displayName: "Bea" });
		expect(store.getState().identity.displayName).toBe("Bea");
		expect(fetch.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(true);
	});

	it("does not rename when the typed name is the stored one", async () => {
		const store = makeStore();
		const fetch = vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(json(200, { deviceId: "dev-bea", displayName: "Bea" }));

		await store.dispatch(ensureDevice("Bea")).unwrap();

		expect(fetch).toHaveBeenCalledTimes(1);
		expect(store.getState().identity).toMatchObject({ status: "ready", displayName: "Bea" });
	});
});
