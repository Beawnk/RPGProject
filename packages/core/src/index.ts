// The "./zod" import runs first (ES modules evaluate imports in order), so jitless is set
// before any schema module below is evaluated. The call here keeps the setting explicit at
// the package entry (Pitfall 5).
import { z } from "./zod";

z.config({ jitless: true });

export * from "./limits";
export * from "./text";
export * from "./ids";
export * from "./errors";
export * from "./result";
export * from "./commands";
export * from "./seats";
export * from "./visibility";
export * from "./revision";
export * from "./chapters";
export * from "./blocks";
export * from "./events";
export * from "./sync";
export * from "./unread";
export * from "./responses";
export * from "./invite";
export * from "./recovery";
export * from "./messages";
export * from "./edits";
export * from "./replies";
export * from "./protocol";
export * from "./presence";
