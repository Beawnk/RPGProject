---
phase: 01-mesa-ao-vivo
plan: 01
subsystem: api
tags: [npm-workspaces, typescript, zod, hono, cloudflare-workers, durable-objects, sqlite, vitest, workerd]

requires: []
provides:
  - "npm-workspaces monorepo with every Phase 1 npm dependency installed at the approved cooldown pins (01-DEPENDENCIES.md) and a check:pins gate"
  - "@rpg/core: limits, normalizeText/countChars/normalizeName, randomBase64Url/newClientCmdId, ERROR_CODES/httpStatusFor, Result, Zod command/seat/event/snapshot schemas, mergeEvents (Zod jitless)"
  - "Worker rpgmesa (Hono 5.0.0) with Directory and TableRoom SQLite Durable Objects declared via top-level exports"
  - "HTTP API: GET /api/health, POST /api/devices, GET /api/devices/me, POST /api/tables (idempotent), GET /api/tables/:id/snapshot (whole feed)"
  - "Server URL decided: https://rpgmesa.bsineleck.workers.dev"
affects: [01-02, 01-03, 01-04, 01-05, 01-06, 01-07, 01-08, 01-09, 01-10, 01-11]

actuals:
  tokens: 12400
  tasks: 2
  commits: 3

tech-stack:
  added: [typescript 6.0.3, vitest 5.1.2, zod 4.6.7, hono 5.0.0, wrangler 4.172.1, "@cloudflare/vitest-plugin 1.11.1", eslint 10.16.0, prettier 3.10.2, "react 19.3.1 (installed, used from 01-02)", "vite 8.4.2 (installed, used from 01-02)"]
  patterns:
    - "Every Durable Object RPC method returns Result<T> (ok/fail with an ErrorCode); the HTTP layer maps it with httpStatusFor"
    - "Schema migrations: _meta.schema_version + ordered statement lists, run under blockConcurrencyWhile, each in transactionSync"
    - "Core modules import z from ./zod, which sets jitless before any schema is built"
    - "Single /api auth gate in src/index.ts: everything except GET /api/health and POST /api/devices needs a Bearer token"
    - "Server tests call the real Worker entry (exports.default.fetch from cloudflare:workers) inside workerd"

key-files:
  created:
    - .planning/phases/01-mesa-ao-vivo/01-DEPENDENCIES.md
    - package.json
    - scripts/check-pins.mjs
    - packages/core/src/index.ts
    - packages/core/src/zod.ts
    - packages/core/src/errors.ts
    - packages/core/src/events.ts
    - packages/core/src/commands.ts
    - apps/server/wrangler.jsonc
    - apps/server/src/index.ts
    - apps/server/src/rooms/Directory.ts
    - apps/server/src/rooms/TableRoom.ts
    - apps/server/src/rooms/migrations.ts
    - apps/server/test/tables.test.ts
    - apps/desktop/package.json
  modified:
    - .gitignore

key-decisions:
  - "Author approved the cooldown pin table (D-29) with Hono 5.0.0; workers.dev subdomain bsineleck, so the server URL is https://rpgmesa.bsineleck.workers.dev"
  - "Root package.json overrides vite to 8.4.2: vitest pulled vite 8.4.4 (inside the 7-day window) as a second, hoisted copy"
  - "Zod jitless is set in packages/core/src/zod.ts (imported by every schema module) because Zod decides JIT when a schema is built, before index.ts's own body runs"
  - "Auth is one /api gate in src/index.ts, so unknown /api paths without a token also answer 401 unauthorized"
  - "npm 11 allowScripts skipped the esbuild and workerd postinstall scripts; wrangler types and workerd tests work without them, so they stay unapproved"

patterns-established:
  - "Result<T> across RPC, {error: ErrorCode} over HTTP, nothing else leaves the API"
  - "Idempotent create: Directory.reserveTable(deviceId, clientCmdId) + idempotent TableRoom.init"

requirements-completed: [ACCS-03, PLAT-06]

coverage:
  - id: D1
    description: "A device is created from a display name only; extra fields such as email/password are rejected with 400 invalid_input; 32 code points accepted, 33 rejected"
    requirement: ACCS-03
    verification:
      - kind: integration
        ref: "apps/server/test/tables.test.ts#POST /api/devices (ACCS-03)"
        status: pass
      - kind: unit
        ref: "packages/core/test/commands.test.ts#createDeviceSchema (ACCS-03)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Every API failure is answered only with {error: ErrorCode} and the status from httpStatusFor (401, 400, 404 not_member, 404 table_not_found)"
    requirement: PLAT-06
    verification:
      - kind: integration
        ref: "apps/server/test/tables.test.ts#authorization, tables"
        status: pass
    human_judgment: false
  - id: D3
    description: "Creating a table seats the creator as gm/human, is idempotent per clientCmdId and the snapshot returns the whole feed with one table.created"
    verification:
      - kind: integration
        ref: "apps/server/test/tables.test.ts#tables"
        status: pass
    human_judgment: false
  - id: D4
    description: "countChars (emoji = 1, CRLF = 1), normalizeName and mergeEvents (dedupe by seq, sorted, incoming wins)"
    verification:
      - kind: unit
        ref: "packages/core/test/text.test.ts, packages/core/test/events.test.ts"
        status: pass
    human_judgment: false

duration: 8min
completed: 2026-12-16
status: complete
---

# Phase 1 Plan 01: Esqueleto local, parte servidor Summary

**Monorepo npm com as dependências aprovadas (pins cooldown), `@rpg/core` com regras e schemas Zod, e Worker Hono 5 com dois Durable Objects SQLite que cria aparelho pelo nome, cria a mesa de forma idempotente com o criador como mestre e devolve o feed inteiro, testado dentro do workerd.**

## Performance

- **Duration:** ~8 min (this continuation run; Task 1's registry lookups were done by the previous executor)
- **Started:** 2026-12-16T21:02:19Z
- **Completed:** 2026-12-16T21:10:26Z
- **Tasks:** 2/2
- **Files modified:** 45 (44 in Task 2, 1 in Task 1)

## Accomplishments

- Approved dependency table, Hono choice and server URL `https://rpgmesa.bsineleck.workers.dev` recorded in [01-DEPENDENCIES.md](./01-DEPENDENCIES.md); later plans read the exact pins from there.
- One `npm install` (343 packages, ~1 min, no Kaspersky interference) with every Phase 1 npm dependency at the exact approved version; `npm run check:pins` enforces it.
- `@rpg/core` implements the full interface contract of the plan (limits, text, ids, errors, result, commands, seats, events, snapshot).
- Worker `rpgmesa`: `Directory` and `TableRoom` (SQLite, top-level `exports`), opaque device token with only its SHA-256 stored, idempotent table creation, whole-feed snapshot, membership check (IDOR), UUID check before `getByName`.
- Tests: 16 core (plain Vitest) + 12 server (inside workerd through `exports.default.fetch`); `npm test` runs all 28 green; `npm run typecheck` green with TypeScript 6.0.3.

## Task Commits

1. **Task 1: Aprovação das dependências da Fase 1 e subdomínio workers.dev** - `b86e1a3` (docs)
2. **Task 2 (tracer): Monorepo + core + Worker** - `5255816` (feat)

**Plan metadata:** see the final `docs(01-01)` commit.

## Files Created/Modified

- `.planning/phases/01-mesa-ao-vivo/01-DEPENDENCIES.md` - approved pins, Hono 5.0.0, server URL, Kaspersky notes
- `package.json`, `.npmrc`, `.gitignore`, `.prettierrc.json`, `.prettierignore`, `tsconfig.base.json`, `vitest.config.ts` - workspace root (scripts typecheck/lint/test/build/dev/deploy/format/check:pins; `overrides.vite`)
- `scripts/check-pins.mjs` - fails on any `^`/`~`/`latest`/`*` except `typescript ~6.0.x` and `@rpg/core *`
- `packages/core/src/*.ts` - `@rpg/core` modules (`zod.ts` sets jitless); `packages/core/test/*.test.ts`
- `apps/server/wrangler.jsonc` - Worker `rpgmesa`, assets `../desktop/dist` with `run_worker_first: ["/api/*"]`, DO bindings, `exports` sqlite, compatibility_date 2026-11-15 (accepted by workerd 1.20261207.1)
- `apps/server/worker-configuration.d.ts` - generated by `wrangler types`
- `apps/server/src/http/*`, `apps/server/src/rooms/*`, `apps/server/src/index.ts` - Hono app, auth gate, routes, Durable Objects, migrations
- `apps/server/test/*` - helpers + `tables.test.ts`; `apps/server/vitest.config.ts` creates `../desktop/dist` at load
- `apps/desktop/package.json` - approved desktop dependencies and `dev`/`build` scripts (SPA arrives in plan 01-02)

## Decisions Made

See `key-decisions` in the frontmatter. The two that change how later plans work:
- Core schema modules must import `z` from `./zod`, never from `"zod"` directly (jitless must be set before schemas are built).
- New `/api` routes are protected by default by the gate in `apps/server/src/index.ts`; a public route must be added to `isPublic` explicitly (plan 01-04's invite preview/join will need this).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Transitive vite 8.4.4 broke the cooldown pin**
- **Found during:** Task 2 (install)
- **Issue:** vitest 5.1.2 depends on `vite ^8`, so npm hoisted vite 8.4.4 (published 2026-12-15, inside the 7-day window) at the root, used by vitest, `@vitejs/plugin-react` and `@tailwindcss/vite`, while `apps/desktop` got its own 8.4.2. Two vite copies and one outside the approved pin.
- **Fix:** `"overrides": { "vite": "8.4.2" }` in the root `package.json` (same approved package and version, nothing new installed).
- **Verification:** `npm ls vite` shows only 8.4.2.
- **Committed in:** `5255816`

**2. [Rule 1 - Bug] `z.config({ jitless: true })` in index.ts runs too late**
- **Found during:** Task 2 (core)
- **Issue:** ES modules evaluate imports before the importing module's body, and Zod 4.6.7 reads `globalConfig.jitless` (and probes `new Function`) when each object schema is constructed. A call in `index.ts`'s body would run after every schema module was already evaluated.
- **Fix:** `packages/core/src/zod.ts` sets jitless and re-exports `z`; every schema module imports from it. `index.ts` imports `./zod` first and keeps the explicit `z.config({ jitless: true })` line (acceptance grep).
- **Committed in:** `5255816`

**3. [Rule 2 - Missing critical] Unknown /api paths without a token**
- **Issue:** The plan's must-have says any `/api` request other than health and device creation without a valid token returns 401; route-level middleware would let unknown paths fall to `notFound` (404).
- **Fix:** One `/api/*` gate in `src/index.ts` with an explicit public list; tested with `/api/qualquer-coisa`.
- **Committed in:** `5255816`

**4. [Minor] Small signature/scope adjustments**
- `runMigrations(storage, migrations)` takes `DurableObjectStorage` (not `sql`) because each migration runs inside `storage.transactionSync`.
- Root `typecheck` also runs `tsc -p apps/server/test` (test files typecheck with the plugin types).
- Added `.prettierignore` (keeps `npm run format` away from `.planning/`, `.claude/`, lockfile and generated types).
- Invalid JSON bodies answer 400 `invalid_input` (Hono's `c.req.json()` throws on bad JSON).

**Total deviations:** 3 auto-fixed (2 Rule 1, 1 Rule 2) + minor adjustments. **Impact:** all needed for the approved pins, the CSP/workerd constraint and the auth truth; no new dependency, no scope creep.

## Issues Encountered

- npm 11.21 `allowScripts` did not run the `esbuild` and `workerd` postinstall scripts ("not yet covered by allowScripts"). Both work through their platform packages (`@esbuild/win32-x64`, `@cloudflare/workerd-windows-64`): `wrangler types` and the workerd tests ran fine, so the scripts were left unapproved (less code executed). If `wrangler dev` or `vite build` ever complains about a missing binary, the fix is `npm install-scripts approve esbuild workerd` (ask the author first).
- Kaspersky did not prompt or block during install, `wrangler types` or the workerd tests.
- Tracer feedback gate: this plan has no expansion tasks after the tracer, so the gate reduced to re-running the full `<verify>` chain (green) before the SUMMARY.

## User Setup Required

None for this plan. `wrangler login` and the first deploy are scheduled in plan 01-03.

## Next Phase Readiness

- Plan 01-02 (SPA) can start: desktop dependencies are installed; it must add `'apps/desktop'` to the root `vitest.config.ts` projects, `tsc -p apps/desktop` to `typecheck`, the `eslint.config.js`, and use `https://rpgmesa.bsineleck.workers.dev` as `PRODUCTION_SERVER_URL`.
- shadcn packages must be fixed at the versions in `01-DEPENDENCIES.md` (shadcn tends to install the newest).

## Self-Check: PASSED
