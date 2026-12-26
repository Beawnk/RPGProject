import { act } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ignoreAnimationTurns } from "./animationTurns";

describe("ignoreAnimationTurns (Phase 2.2, cost of the ornaments at rest)", () => {
	const root = document.createElement("div");
	const portal = document.createElement("div");

	afterEach(() => vi.restoreAllMocks());

	it("keeps React from listening to the turns of animations, in the root and in a portal", async () => {
		const listen = vi.spyOn(EventTarget.prototype, "addEventListener");
		ignoreAnimationTurns(root, portal);
		const onClick = vi.fn();
		const app = createRoot(root);
		await act(async () =>
			app.render(<>{createPortal(<button type="button" onClick={onClick} />, portal)}</>),
		);

		const typesOf = (target: EventTarget) =>
			listen.mock.calls.filter((_, i) => listen.mock.contexts[i] === target).map(([type]) => type);
		for (const container of [root, portal]) {
			expect(typesOf(container)).toContain("click");
			expect(typesOf(container).filter((type) => /animationiteration/i.test(type))).toEqual([]);
		}
		document.body.append(portal);
		portal.querySelector("button")!.click();
		expect(onClick).toHaveBeenCalledTimes(1);

		await act(async () => app.unmount());
		portal.remove();
	});
});
