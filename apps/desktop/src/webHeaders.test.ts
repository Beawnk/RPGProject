import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * The web build (served by the Worker as static assets) gets its security headers from
 * public/_headers, not from tauri.conf.json. Nothing else checks that file, so an accidental
 * edit would silently weaken the browser version (01-UAT item 5, decided 2026-12-17).
 */
// Built from the file's own path: Vite rewrites a literal `new URL("…", import.meta.url)`
// into an asset URL, which readFileSync cannot open.
const headersFile = readFileSync(
	resolve(dirname(fileURLToPath(import.meta.url)), "../public/_headers"),
	"utf8",
);

/** Header lines of the `/*` block, as a name → value map (names lowercased). */
function headersForAllPaths(): Map<string, string> {
	const lines = headersFile.split(/\r?\n/);
	const start = lines.findIndex((line) => line.trim() === "/*");
	expect(start, "_headers must have a /* block").toBeGreaterThanOrEqual(0);
	const headers = new Map<string, string>();
	for (const line of lines.slice(start + 1)) {
		if (!/^\s+\S/.test(line)) break; // the block ends at the first non-indented line
		const separator = line.indexOf(":");
		headers.set(line.slice(0, separator).trim().toLowerCase(), line.slice(separator + 1).trim());
	}
	return headers;
}

/** CSP as directive → list of sources. */
function cspDirectives(): Map<string, string[]> {
	const csp = headersForAllPaths().get("content-security-policy");
	expect(csp, "the /* block must set Content-Security-Policy").toBeDefined();
	return new Map(
		(csp ?? "")
			.split(";")
			.map((part) => part.trim().split(/\s+/))
			.filter((tokens) => tokens[0])
			.map(([name, ...sources]) => [name, sources]),
	);
}

describe("web build security headers (public/_headers)", () => {
	it("only allows the app's own origin for scripts and connections", () => {
		const csp = cspDirectives();
		expect(csp.get("default-src")).toEqual(["'self'"]);
		expect(csp.get("script-src")).toEqual(["'self'"]);
		// Same origin as the Worker: /api and the WebSocket never need another host.
		expect(csp.get("connect-src")).toEqual(["'self'"]);
	});

	it("blocks plugins, base-tag hijacking and framing", () => {
		const csp = cspDirectives();
		expect(csp.get("object-src")).toEqual(["'none'"]);
		expect(csp.get("base-uri")).toEqual(["'none'"]);
		expect(csp.get("frame-ancestors")).toEqual(["'none'"]);
	});

	it("never allows inline or eval'd scripts anywhere in the policy", () => {
		for (const [directive, sources] of cspDirectives()) {
			if (directive === "style-src") continue; // Radix positions popovers with inline styles
			expect(sources, directive).not.toContain("'unsafe-inline'");
			expect(sources, directive).not.toContain("'unsafe-eval'");
		}
	});

	it("keeps the companion headers", () => {
		const headers = headersForAllPaths();
		expect(headers.get("x-content-type-options")).toBe("nosniff");
		expect(headers.get("referrer-policy")).toBe("no-referrer");
	});
});
