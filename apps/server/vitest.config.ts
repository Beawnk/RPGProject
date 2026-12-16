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
	},
});
