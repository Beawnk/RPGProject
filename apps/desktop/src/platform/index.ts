import { isTauri } from "@tauri-apps/api/core";
import { browserPlatform } from "./browser";
import { tauriPlatform } from "./tauri";
import type { Platform } from "./types";

/** Picked once at startup: the installed app (Tauri) or the web version. */
export const platform: Platform = isTauri() ? tauriPlatform : browserPlatform;

export type { Platform, TokenStore } from "./types";
