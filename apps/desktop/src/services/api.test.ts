import { afterEach, describe, expect, it, vi } from "vitest";
import { deviceIdentitySchema } from "@rpg/core";
import { ApiError, apiFetch, REQUEST_TIMEOUT_MS } from "./api";

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe("apiFetch timeout (WR-58)", () => {
	it("gives up on a hung request after REQUEST_TIMEOUT_MS with a network error", async () => {
		vi.useFakeTimers();
		vi.spyOn(globalThis, "fetch").mockImplementation(
			(_input, init) =>
				new Promise<Response>((_resolve, reject) => {
					init?.signal?.addEventListener("abort", () =>
						reject(new DOMException("aborted", "AbortError")),
					);
				}),
		);

		const request = apiFetch("GET", "/api/devices/me", deviceIdentitySchema);
		const outcome = expect(request).rejects.toEqual(new ApiError("network"));
		await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1);
		await vi.advanceTimersByTimeAsync(1);
		await outcome;
	});

	it("does not abort a request that answers in time", async () => {
		vi.useFakeTimers();
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(JSON.stringify({ deviceId: "dev-bea", displayName: "Bea" }), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			}),
		);

		await expect(apiFetch("GET", "/api/devices/me", deviceIdentitySchema)).resolves.toEqual({
			deviceId: "dev-bea",
			displayName: "Bea",
		});
		expect(vi.getTimerCount()).toBe(0);
	});
});
