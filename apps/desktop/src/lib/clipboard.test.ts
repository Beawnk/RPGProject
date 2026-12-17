import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText } from "./clipboard";

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("copyText", () => {
	it("returns true after the clipboard accepts the text", async () => {
		const writeText = vi.fn().mockResolvedValue(undefined);
		vi.stubGlobal("navigator", { clipboard: { writeText } });
		expect(await copyText("K7M-3QX")).toBe(true);
		expect(writeText).toHaveBeenCalledWith("K7M-3QX");
	});

	it("returns false when the clipboard refuses", async () => {
		vi.stubGlobal("navigator", {
			clipboard: { writeText: vi.fn().mockRejectedValue(new Error("no")) },
		});
		expect(await copyText("K7M-3QX")).toBe(false);
	});

	it("returns false when there is no clipboard API (not a secure context)", async () => {
		vi.stubGlobal("navigator", {});
		expect(await copyText("K7M-3QX")).toBe(false);
	});
});
