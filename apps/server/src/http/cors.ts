import { cors } from "hono/cors";

/**
 * PLAT-03 / T-03-02: the only cross-origin caller is the installed app (http://tauri.localhost,
 * `useHttpsScheme` false). The web version and `tauri dev` are same-origin (the Worker itself or
 * the Vite proxy), so no dev origin is listed.
 */
export const ALLOWED_ORIGINS: readonly string[] = ["http://tauri.localhost"];

/** Bearer header auth, no cookies: credentials mode stays off. */
export const corsMiddleware = cors({
	origin: (origin) => (ALLOWED_ORIGINS.includes(origin) ? origin : null),
	allowHeaders: ["Authorization", "Content-Type"],
	allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
	maxAge: 600,
});
