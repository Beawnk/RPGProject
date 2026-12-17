---
phase: 01-mesa-ao-vivo
plan: 08
subsystem: navigation-identity
tags: [react, redux-toolkit, hono, durable-objects, navigation, rename, pt-br]
status: complete

requires:
  - "01-03: Directory memberships index, StartGate placeholder, prefs.ts (last table id), identitySlice (loadIdentity, ensureDevice)"
  - "01-04/01-05: S2 JoinScreen, CreateScreen, InviteDialog dialog pattern (data in a child of DialogContent)"
  - "01-06: TableRoom.broadcast + seats message, socket.ts dispatching seatsUpdated, ws.test.ts connect()/waitFor() pattern"
provides:
  - "core: renameDeviceSchema (strict), myTableSchema, myTablesSchema (+ MyTable, MyTables types)"
  - "server: Directory.listTables(deviceId), Directory.renameDevice(deviceId, name) → { tableIds }, TableRoom.renameSeat(deviceId, name)"
  - "HTTP: GET /api/me/tables → { tables }, PATCH /api/devices/me { displayName } → { deviceId, displayName }"
  - "client: api.getMyTables, api.renameDevice (apiFetch now accepts PATCH), prefs.getLastOpenedMap / markOpened (openTable calls it), lib/orderTables.orderMyTables"
  - "client: tablesSlice (items, status idle|loading|ready|error, loadMyTables), identity thunk renameDevice"
  - "client: WelcomeScreen (S1), TablesScreen (S4, route /mesas), full StartGate tree (navigates to /mesa/:id with state { fromStart: true })"
  - "client: NameDialog (D2), NameLine (S2/S3 'Trocar nome'), CreateTableForm shared by CreateScreen and CreateTableDialog"
  - "S5 header: ghost 'Minhas mesas' (ArrowLeft) → /mesas, always visible"
affects: [01-09, 01-10, 01-11]

actuals:
  tokens: 21000     # chars/4 over the realized diff (~80k chars) + this SUMMARY
  tasks: 2
  commits: 4        # 24a4177, 2aa435e, 2f11a88 + final docs commit

tech-stack:
  added: []
  patterns:
    - "S1 is not a route of its own: StartGate ('/') and TablesScreen ('/mesas') render WelcomeScreen when the device has no tables, so the UI-SPEC 'sem mesas, esta rota mostra S1' holds on both"
    - "Rename fan-out: Directory returns the membership table ids, the route calls renameSeat room by room (try/catch per room), each room broadcasts its own seats message; clients already handle `seats` (01-06)"
    - "NameLine is a controlled piece: the form owns value/editing/error and decides when to save (rename before create/join, only when the normalized name changed)"
    - "Dialog without a separate description passes aria-describedby={undefined} to DialogContent (Radix's documented opt-out) instead of a hidden duplicate text"

key-files:
  created:
    - apps/server/src/http/routes/me.ts
    - apps/server/test/me.test.ts
    - apps/desktop/src/lib/orderTables.ts
    - apps/desktop/src/lib/orderTables.test.ts
    - apps/desktop/src/store/tablesSlice.ts
    - apps/desktop/src/routes/WelcomeScreen.tsx
    - apps/desktop/src/routes/TablesScreen.tsx
    - apps/desktop/src/routes/StartGate.test.tsx
    - apps/desktop/src/features/identity/NameDialog.tsx
    - apps/desktop/src/features/identity/NameDialog.test.tsx
    - apps/desktop/src/features/identity/NameLine.tsx
    - apps/desktop/src/features/tables/CreateTableForm.tsx
    - apps/desktop/src/features/tables/CreateTableDialog.tsx
  modified:
    - packages/core/src/commands.ts
    - packages/core/test/commands.test.ts
    - apps/server/src/index.ts
    - apps/server/src/rooms/Directory.ts
    - apps/server/src/rooms/TableRoom.ts
    - apps/server/src/http/routes/devices.ts
    - apps/desktop/src/services/api.ts
    - apps/desktop/src/services/prefs.ts
    - apps/desktop/src/store/store.ts
    - apps/desktop/src/store/identitySlice.ts
    - apps/desktop/src/store/tableSlice.ts
    - apps/desktop/src/routes/router.tsx
    - apps/desktop/src/routes/StartGate.tsx
    - apps/desktop/src/routes/TableScreen.tsx
    - apps/desktop/src/routes/CreateScreen.tsx
    - apps/desktop/src/routes/JoinScreen.tsx
    - apps/desktop/src/strings.ts

key-decisions:
  - "StartGate treats a device whose identity check got no answer (token stored, server unreachable) like a known device: last table, else loadMyTables; a failed list load goes to /mesas, where plan 01-09 draws the error with its retry. Only 'anonymous' (no token / token rejected) goes straight to S1"
  - "S4 order lives in a pure function (orderMyTables): opened tables by lastOpenedAt desc, then never-opened ones by joinedAt desc; lastOpenedAt is a host-scoped localStorage map written by markOpened (which also sets the last table id)"
  - "TablesScreen reloads GET /api/me/tables on every visit and keeps showing the current items while it reloads (no flicker when coming back from S5)"
  - "PATCH /api/devices/me is best effort per room: the Directory rename is the source of truth, a room that fails keeps the old seat name until the next rename (the request still answers 200)"
  - "'Trocar nome' in S2/S3 saves the rename before create/join only when the normalized name differs; a failed save shows the D2 error copy under the name field and does not create/join"
  - "S2 'Voltar' shows when there is no :code or the device has tables (JoinScreen loads the tables once the identity is known) and goes to /mesas or /; S3 full-screen gets 'Voltar' with the same target rule"
  - "D2 input uses aria-label 'Seu nome' instead of a visible Label: the dialog title already reads 'Seu nome', a second visible label would repeat it"

requirements-completed: [ACCS-03]

duration: 11min
completed: 2026-12-17
---

# Phase 1 Plan 08: Minhas mesas, boas-vindas e o meu nome Summary

**"Vamos jogar?" for new devices, "Minhas mesas" listing every table with its Mestre/Jogador badge (last opened first), the app reopening the last table, and a device rename (D2 or "Trocar nome") that renames the seat in every table, past messages included, pushed live to connected participants.**

## Performance

- **Duration:** about 11 min
- **Started:** 2026-12-17T02:14:15Z
- **Completed:** 2026-12-17T02:25:00Z
- **Tasks:** 2 (tracer + TDD)
- **Files:** 13 created, 17 modified

## Accomplishments

- `GET /api/me/tables` lists only the authenticated device's memberships (T-08-01 tested: another device sees an empty list; no token is 401).
- `PATCH /api/devices/me` renames the device, then each seat; snapshots of both tables (GM table and joined table) show the new name, the `table.created` event resolves to it, and a connected socket of the table receives `{ type: 'seats' }` with it. Empty name and extra keys are 400 `invalid_input` (T-08-03).
- StartGate follows the UI-SPEC tree; the four branches are tested (anonymous → S1, last table → `/mesa/:id` with `{ fromStart: true }`, tables → `/mesas`, no tables → S1).
- S1 with the two option buttons ("Entrar com código" primary and focused, "Criar uma mesa" outline), S4 with header, actions row, card links (2-line clamp, badge, chevron), D2 from the S4 header, S3 as a Dialog from S4, "Minhas mesas" back button in S5.
- Suite: 259 tests green in 33 files (was 230 in 29).

## Task Commits

1. **Task 1 (tracer): Minhas mesas, boas-vindas e a árvore da primeira abertura** - `24a4177` (feat)
2. **Task 2 RED: failing tests for rename, D2 and NameLine** - `2aa435e` (test)
3. **Task 2 GREEN: rename em todas as mesas, Trocar nome em S2/S3, S3 como diálogo** - `2f11a88` (feat)

No REFACTOR commit (nothing to clean after GREEN).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `/api/me` mounted in `apps/server/src/index.ts`, not `http/app.ts`**
- **Found during:** Task 1
- **Issue:** The plan lists `http/app.ts`, but since 01-03 every route and the `/api/*` auth gate live in `src/index.ts`; `app.ts` only builds the Hono app (CORS, error handlers).
- **Fix:** `app.route("/api/me", me)` next to the other routes in `index.ts`; the gate covers it (not in `isPublic`).
- **Commit:** 24a4177

**2. [Rule 3 - Blocking] `tableSlice.ts` touched to call `markOpened`**
- **Found during:** Task 1
- **Issue:** The plan says `markOpened` is "called by openTable", but `tableSlice.ts` is not in `files_modified`.
- **Fix:** `openTable` now calls `markOpened(snapshot.table.id, Date.now())` instead of `setLastTableId` (markOpened sets both).
- **Commit:** 24a4177

**3. [Rule 2 - Missing] S2 rename failure handling and a second NameLine integration test**
- **Found during:** Task 2
- **Issue:** The plan does not say what S2/S3 do when the rename before create/join fails.
- **Fix:** The D2 save error ("Não foi possível salvar o nome. Tente de novo.") shows under the name field, focus goes there, nothing is created or joined. Covered by the S2 test in `NameDialog.test.tsx` (fail once, then succeed and join).
- **Commit:** 2f11a88

**4. [Scope] WS helpers duplicated in `me.test.ts`**
- `connect()`/`waitFor()` from `ws.test.ts` are local to that file; rather than refactor a file outside the plan, `me.test.ts` has its own small copies. A later plan can move both into `test/helpers.ts`.

### Tracer gate

The workflow config is not in auto mode, but the orchestrator ran this plan as autonomous with "human-check is not a blocking gate". The tracer `<verify>` was re-run end to end after the commit (server me.test 3/3, desktop orderTables + StartGate 7/7, core commands 11/11, typecheck, lint) before Task 2 started.

## Known Stubs

Intentional, resolved by plan 01-09 (not blocking this plan's goal):

| File | What | Resolved by |
|------|------|-------------|
| apps/desktop/src/routes/TablesScreen.tsx | `tablesSlice.status` 'loading' and 'error' draw nothing yet below the title (3 Skeletons / "Não foi possível carregar suas mesas." + "Tentar de novo") | 01-09 Task 2 |
| apps/desktop/src/routes/TablesScreen.tsx | The `{ notice: 'lastTableGone' }` line at the top of S4 | 01-09 Task 1 |
| apps/desktop/src/routes/StartGate.tsx | `fromStart` is set but not consumed yet (TableScreen falls back to S4 when the last table is gone) | 01-09 Task 1 |

The `.planning/WINDOWS.md` ledger does not exist in this project, so nothing was appended there.

## Manual checks pending

- Local: a fresh browser profile opens on "Vamos jogar?"; after creating one table and joining another (second device's code), "Minhas mesas" lists both with "Mestre"/"Jogador" badges, the last opened first; reopening the app goes straight to the last table, whose "Minhas mesas" button leads back to the list. (Task 1 human-check)
- Visual: S1 top margin 48px on short windows and 64px on windows at least 768px tall (`[@media(min-height:768px)]:pt-16`); S4 card links with a 60-character table name clamp at 2 lines.
- D2 rename with two browsers on the same table: the other participant's feed relabels past messages right away.

## Verification

- `npx vitest run --project server me.test`: 7 passed (list, isolation, 401, rename propagation, socket seats, invalid input, 401).
- `npx vitest run --project desktop orderTables StartGate NameDialog`: all passed.
- `npx vitest run --project core commands`: 11 passed.
- Full gate: `npm run check:pins` ok, `npm run typecheck` ok, `npm run lint` ok, `npx vitest run` 259 passed in 33 files.
- `grep -c 'renameSeat' apps/server/src/http/routes/devices.ts` = 1; `grep -c 'path: "/mesas"' apps/desktop/src/routes/router.tsx` = 1.

## Threat Flags

None beyond the plan's register: both new endpoints sit behind the existing `/api/*` device gate; T-08-01 and T-08-03 are mitigated and tested.

## Next Phase Readiness

- 01-09 can consume `fromStart`, `tablesSlice.status`, `clearLastTableId` and add `setUnauthorizedHandler` on top of `apiFetch` (PATCH is already in `Method`).

## Self-Check: PASSED
