import { browserPlatform } from "./browser";
import type { Platform } from "./types";

/** Picked once at startup. Plan 01-03 adds the Tauri branch (isTauri()). */
export const platform: Platform = browserPlatform;

export type { Platform, TokenStore } from "./types";
