import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Set by the Tauri CLI (plan 01-03); undefined for the web build and plain `vite`.
const tauriDevHost = process.env.TAURI_DEV_HOST;

export default defineConfig({
	plugins: [react(), tailwindcss()],
	resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
	clearScreen: false,
	server: {
		port: 5173,
		strictPort: true,
		host: tauriDevHost || false,
		watch: { ignored: ["**/src-tauri/**"] },
		// Same origin in dev: /api (and the WebSocket upgrade) go to `wrangler dev`.
		proxy: { "/api": { target: "http://localhost:8787", ws: true } },
	},
	envPrefix: ["VITE_", "TAURI_ENV_"],
	build: {
		// Tauri sets TAURI_ENV_PLATFORM; the web build keeps Vite's default browser target.
		target: process.env.TAURI_ENV_PLATFORM
			? process.env.TAURI_ENV_PLATFORM === "windows"
				? "chrome105"
				: "safari13"
			: undefined,
		minify: !process.env.TAURI_ENV_DEBUG,
		sourcemap: !!process.env.TAURI_ENV_DEBUG,
		// A font is never inlined, whatever its size: the CSP (font-src 'self') refuses a data: URI.
		// undefined keeps Vite's default for the other assets.
		assetsInlineLimit: (file) => (/\.(ttf|woff2)$/.test(file) ? false : undefined),
	},
	test: {
		name: "desktop",
		environment: "jsdom",
		setupFiles: ["./src/test/setup.ts"],
	},
});
