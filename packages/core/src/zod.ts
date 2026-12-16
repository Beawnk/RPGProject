import { z } from "zod";

// Pitfall 5: Zod's JIT probes `new Function`, which CSP (Tauri, web) and workerd forbid.
// Zod decides JIT per schema when the schema is built, so this must run before any schema
// exists: every core module imports `z` from here instead of from "zod".
z.config({ jitless: true });

export { z };
