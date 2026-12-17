---
phase: 01-mesa-ao-vivo
plan: 09
subsystem: navigation-errors
tags: [react, redux-toolkit, react-router, error-states, accs-04, pt-br]
status: complete

requires:
  - "01-08: TablesScreen (S4), StartGate (navigates to /mesa/:id with { fromStart: true }), tablesSlice (status idle|loading|ready|error), prefs.clearLastTableId"
  - "01-06: TableScreen (S5) with openTable, socket.ts connectTable"
  - "01-02: ApiError, apiFetch, strings.ts + the no-literal-JSX-text lint guard"
provides:
  - "client: tableSlice.loadError (ApiError code of the last rejected openTable; was errorCode)"
  - "client: routes/openErrorKind.ts → 'offline' | 'notFound' (not_member and table_not_found read the same)"
  - "client: S5 states 'Não foi possível abrir a mesa' (Tentar de novo primary + Voltar para minhas mesas outline) and 'Mesa não encontrada' (Voltar para minhas mesas)"
  - "client: fromStart consumed — a gone last table clears it and navigates to /mesas with state { notice: 'lastTableGone' }; S4 shows the notice"
  - "client: S4 three 64px Skeletons while loading, 'Não foi possível carregar suas mesas.' + outline 'Tentar de novo' on error"
  - "client: api.setUnauthorizedHandler; apiFetch calls it once per 401 (except ticket_invalid) before throwing ApiError('unauthorized')"
  - "client: identity thunk forgetDevice (identity anonymous first, then last table and token cleared); store.installUnauthorizedHandler(store, router) installed in main.tsx"
affects: [01-10, 01-11]

actuals:
  tokens: 11000     # chars/4 over the realized diff (~33k chars) + this SUMMARY
  tasks: 2
  commits: 4        # 9de4df8, 7714fa2, 442f941 + final docs commit

tech-stack:
  added: []
  patterns:
    - "Screen tests mock the global fetch (vi.spyOn(globalThis, 'fetch')) instead of the api module, so apiFetch → ApiError → thunk → slice → screen runs for real on the client"
    - "The 401 handler is installed from main.tsx with the router instance (store.ts cannot import the router: router → TableScreen → socket.ts → store would be a cycle)"
    - "A 401 on S2/S3 (/entrar, /criar) forgets the device but keeps the person on the screen: lazy registration creates a new device on submit, and an invite link is not lost"

key-files:
  created:
    - apps/desktop/src/routes/openErrorKind.ts
    - apps/desktop/src/routes/TableScreen.test.tsx
    - apps/desktop/src/routes/TablesScreen.test.tsx
  modified:
    - apps/desktop/src/store/tableSlice.ts
    - apps/desktop/src/routes/TableScreen.tsx
    - apps/desktop/src/routes/TablesScreen.tsx
    - apps/desktop/src/strings.ts
    - apps/desktop/src/services/api.ts
    - apps/desktop/src/store/identitySlice.ts
    - apps/desktop/src/store/store.ts
    - apps/desktop/src/store/tablesSlice.ts
    - apps/desktop/src/main.tsx

decisions:
  - "01-09: a 401 on /entrar or /criar forgets the device without leaving the screen (invite links survive a stale token; the form registers a new device)"
  - "01-09: apiFetch treats every 401 as 'device unknown' except ticket_invalid (the WebSocket ticket's 401), checked from the error body"

metrics:
  duration: 9min
  completed: 2026-12-16
---

# Phase 1 Plan 09: Saída para todo beco Summary

S5 now explains a table that will not open ("Não foi possível abrir a mesa", with retry) or that is gone/not this device's ("Mesa não encontrada"), always with "Voltar para minhas mesas"; a gone last table reopened from the start goes to S4 with the notice; S4 has its loading Skeletons and load-error retry; and a 401 from the server forgets the device and returns to S1 through a single `setUnauthorizedHandler` installed at startup.

## What was built

**Task 1 (tracer), commit 9de4df8.** `tableSlice.errorCode` renamed to `loadError` (same lifecycle: set on rejected, cleared on pending and on snapshotLoaded). New pure helper `openErrorKind(code)` in `routes/openErrorKind.ts`. `TableScreen` renders the two centered states from the UI-SPEC copy (new `strings.table.backToTablesLong`), with "Tentar de novo" as the only primary button. When the state is notFound and the navigation carries `{ fromStart: true }`, an effect calls `clearLastTableId()` and navigates to `/mesas` (replace) with `{ notice: 'lastTableGone' }`; nothing is drawn meanwhile. `TablesScreen` shows the muted notice line (`role="status"`) at the top of S4. Tracer re-verified end to end before expanding (7 tests, typecheck, lint).

**Task 2 (TDD), commits 7714fa2 (RED) and 442f941 (GREEN).**
- `apiFetch` parses the body once; on a non-2xx with status 401 (and an error code other than `ticket_invalid`) it calls the registered handler once and throws `ApiError('unauthorized')`. Other failures keep the earlier code mapping.
- `forgetDevice` dispatches `deviceForgotten` synchronously (identity anonymous, checked), then clears the last table and the token. `loadIdentity.fulfilled` ignores its result when the identity was already settled meanwhile, so a check in flight never revives a forgotten device.
- `installUnauthorizedHandler(store, router)` in `store.ts`, called in `main.tsx`: forget + `navigate('/', { replace: true })`, except on `/entrar*` and `/criar`.
- S4: three `h-16` Skeletons while `tables.status` is idle/loading; on error, "Não foi possível carregar suas mesas." + outline "Tentar de novo" dispatching `loadMyTables` again.

## Verification

- `npx vitest run --project desktop routes/TablesScreen.test routes/TableScreen.test`: 16 passed.
- Full gate: `npm run check:pins` ok, `npm run typecheck` ok, `npm run lint` ok, `npx vitest run` 275 passed in 35 files (was 259 in 33).
- Acceptance greps: `A última mesa aberta não está mais disponível.` appears once in strings.ts; `loadError` in tableSlice.ts; `setUnauthorizedHandler` in api.ts.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A 401 on S2/S3 would have thrown away an invite link**
- **Found during:** Task 2
- **Issue:** JoinScreen and CreateTableForm call `loadIdentity` on mount; with a stale token that answers 401, a handler that always navigates to `/` would take a friend who clicked `#/entrar/K7M3QX` away from the invite.
- **Fix:** the handler forgets the device everywhere but only navigates when the current route is not `/entrar*` or `/criar`; the form then registers a new device on submit (ensureDevice finds no token). Covered by a test.
- **Files modified:** apps/desktop/src/store/store.ts
- **Commit:** 442f941

**2. [Rule 1 - Bug] Race between the identity check and the 401 handler**
- **Found during:** Task 2
- **Issue:** S4 starts `loadIdentity` and `loadMyTables` together; if the list 401s first and `getMe` answers afterwards, `loadIdentity.fulfilled` would set the forgotten device back to ready.
- **Fix:** `loadIdentity.fulfilled` keeps the settled identity when `checked` is already true; `forgetDevice` marks the identity anonymous synchronously, before any await.
- **Files modified:** apps/desktop/src/store/identitySlice.ts
- **Commit:** 442f941

**3. [Rule 2 - Correctness] `ticket_invalid` is also a 401**
- **Issue:** core maps `ticket_invalid` to HTTP 401; it means a used/expired WebSocket ticket, not an unknown device.
- **Fix:** apiFetch reads the error body first and does not call the handler for `ticket_invalid`. A 401 with no JSON body counts as unauthorized.
- **Commit:** 442f941

**4. [Rule 3 - Blocking] Handler installed from `main.tsx` (not in files_modified)**
- **Issue:** registering it inside `store.ts` with the router would create an import cycle (router → TableScreen → socket.ts → store).
- **Fix:** `store.ts` exports `installUnauthorizedHandler(store, router)`; `main.tsx` calls it once. Tests install it with their memory router.
- **Commit:** 442f941

Also: `openErrorKind` lives in its own file next to TableScreen (the plan allowed "in TableScreen.tsx or next to it"; a non-component export in a route file trips react-refresh), and the `tablesSlice.ts` comment that pointed at plan 01-09 was updated.

## Known Stubs

None. The three stubs listed by 01-08 (S4 loading/error, the lastTableGone notice, `fromStart` not consumed) are resolved.

## Manual checks pending

- Task 1 human-check (local, `npm run build` + `npm run dev:server`): open `http://localhost:8787/#/mesa/00000000-0000-4000-8000-000000000000` → "Mesa não encontrada" with "Voltar para minhas mesas"; with a real table open, stop `wrangler dev` and reload → "Não foi possível abrir a mesa"; start it again and click "Tentar de novo" → the feed appears. Not run here (automated equivalents pass).
- Note for that check: with the server down, the WebSocket reconnect loop (01-06) keeps trying in the background; the open-error state does not depend on it.

## Threat Flags

None. T-09-01 (token loop) and T-09-02 (same copy for not_member and table_not_found) are mitigated and tested.

## TDD Gate Compliance

Task 2: `test(01-09)` 7714fa2 (9 failing) → `feat(01-09)` 442f941 (all green). No refactor commit needed.

## Self-Check: PASSED
