import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// wrangler.jsonc serves ../desktop/dist as static assets; the folder must exist before the
// SPA is ever built (tests and CI run without it).
mkdirSync(fileURLToPath(new URL("../desktop/dist", import.meta.url)), { recursive: true });

export default defineConfig({
	plugins: [cloudflareTest({ wrangler: { configPath: "./wrangler.jsonc" } })],
	test: {
		name: "server",
		setupFiles: ["./test/setup.ts"],
		// Tests that create devices, a table and several Durable Object calls take ~3 s on their
		// own inside workerd; with the whole repo suite running in parallel they crossed Vitest's
		// default 5 s and failed now and then (2026-12-17). 15 s keeps a real hang visible.
		testTimeout: 15000,
	},
});
