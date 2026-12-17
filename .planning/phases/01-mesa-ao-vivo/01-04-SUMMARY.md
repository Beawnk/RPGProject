---
phase: 01-mesa-ao-vivo
plan: 04
subsystem: invites
tags: [invite-code, join, rate-limit, durable-objects, transactionSync, react, s2, d1, pt-br]
status: complete

requires:
  - "01-01: core contracts (errors, result, seats, limits INVITE_TTL_MS/MAX_PLAYERS), Directory/TableRoom with runMigrations, /api auth gate with isPublic list"
  - "01-02: React SPA, CreateScreen pattern, ensureDevice (lazy device), messageForError/errorText, platform.webBaseUrl()"
  - "01-03: deployed Worker URL (PRODUCTION_SERVER_URL) used by the installed app for invite links"
provides:
  - "core invite.ts: INVITE_ALPHABET, INVITE_CODE_LENGTH, normalizeInviteCode, extractInviteCode, isValidInviteCode, formatInviteCode, generateInviteCode, inviteStatus, InviteRecord, inviteStatusSchema, inviteCodeSchema, invitePreviewSchema, activeInviteSchema, inviteStateSchema, joinResultSchema"
  - "core seats.ts: SeatAction and can(seat, action) (gm: post:narration, invite:manage; player: post:action, post:speech)"
  - "Directory v2 invite_codes + allocateInviteCode/releaseInviteCode/tableForCode; TableRoom v2 invites + getInvite/setInvite/join/preview"
  - "HTTP: GET/POST /api/tables/:tableId/invite (GM only), GET /api/invites/:code/preview (public, limited), POST /api/invites/:code/join (Bearer, limited)"
  - "limitByIp middleware over the PUBLIC_LIMITER ratelimits binding (30 per 60 s per cf-connecting-ip) on POST /api/devices, preview and join"
  - "Client: lib/format.ts (formatTime, formatDayMonth, formatFullDateTime, formatNumber, dayLabel), api getInvite/createInvite/previewInvite/joinInvite, inviteLink, InviteDialog (first slice), JoinScreen at /entrar and /entrar/:code, Convidar button for the GM"
affects: [01-05, 01-06, 01-07, 01-08]

actuals:
  tokens: 23500     # chars/4 over the realized diff (~84.8k chars, generated worker-configuration.d.ts excluded) + this SUMMARY
  tasks: 2
  commits: 4        # f5765d0, 7e5299a, d35bda3 + final docs commit

tech-stack:
  added: []
  patterns:
    - "Room decides, Directory indexes: invite status is computed in TableRoom with core inviteStatus; the Directory only maps code -> tableId and keeps every code ever issued (revoked codes answer 'revoked', never 'unknown', and are never reused)"
    - "Check and write in one transactionSync (setInvite, join) with no await in between; other objects are called only after (Pitfall 3)"
    - "Join is idempotent end to end: an existing seat returns alreadyMember before any invite check, then upsertMembership runs again"
    - "Public routes are listed in isPublic (src/index.ts); limitByIp is attached per route"
    - "Server tests send a distinct cf-connecting-ip per request by default (helpers.call), so only the rate-limit test shares a bucket"
    - "Dialogs that fetch on open put the fetching state in a child mounted inside DialogContent (Radix mounts content only while open), which avoids setState inside an effect"

key-files:
  created:
    - packages/core/src/invite.ts
    - packages/core/test/invite.test.ts
    - packages/core/test/seats.test.ts
    - apps/server/src/http/routes/invites.ts
    - apps/server/src/http/ratelimit.ts
    - apps/server/test/join.test.ts
    - apps/server/test/invites.test.ts
    - apps/desktop/src/lib/format.ts
    - apps/desktop/src/lib/format.test.ts
    - apps/desktop/src/features/invite/link.ts
    - apps/desktop/src/features/invite/InviteDialog.tsx
    - apps/desktop/src/routes/JoinScreen.tsx
    - apps/desktop/src/routes/JoinScreen.test.tsx
  modified:
    - packages/core/src/seats.ts
    - packages/core/src/index.ts
    - apps/server/wrangler.jsonc
    - apps/server/worker-configuration.d.ts
    - apps/server/src/index.ts
    - apps/server/src/rooms/migrations.ts
    - apps/server/src/rooms/Directory.ts
    - apps/server/src/rooms/TableRoom.ts
    - apps/server/src/http/routes/tables.ts
    - apps/server/src/http/routes/devices.ts
    - apps/server/test/helpers.ts
    - apps/desktop/src/strings.ts
    - apps/desktop/src/services/api.ts
    - apps/desktop/src/routes/router.tsx
    - apps/desktop/src/routes/TableScreen.tsx
    - apps/desktop/src/components/ui/dialog.tsx

key-decisions:
  - "The PUBLIC_LIMITER ratelimits binding is used as planned (no Directory rate_hits fallback): miniflare honors it in the test runtime; availability on the deployed Free plan is still to be confirmed at the next deploy (A3)"
  - "The preview and invite routes are mounted in src/index.ts (where the auth gate and isPublic live since 01-01), not in http/app.ts as the plan text said"
  - "S2 shows the format error live as soon as a character outside the alphabet (or a 7th symbol) is typed, and on submit when the code is short"
  - "Join errors read the table name and expiry date from the last preview, so 'A mesa {nome} já está cheia' and 'venceu em {data}' are filled when the preview loaded"

requirements-completed: [ACCS-02, ACCS-03]

duration: 13min
completed: 2026-12-17
---

# Phase 1 Plan 04: Entrar na mesa com um código Summary

**Invite codes of 6 symbols from a 31-character alphabet (no 0/O/1/I/L), valid 7 days and replaced by a new one. The public preview is rate-limited per IP and returns only 4 fields. Joining needs just the code and a name, is idempotent, and can't overfill the table even under concurrency. The S2 screen explains in pt-BR why a code doesn't work before the friend types a name.**

## Performance

- **Duration:** 13 min
- **Started:** 2026-12-17T01:26:59Z
- **Completed:** 2026-12-17T01:40Z
- **Tasks:** 2 (tracer + TDD)
- **Files modified:** 29

## Accomplishments

- GM clicks "Convidar" → "Gerar convite" and gets an `XXX-XXX` code, the `{origem}/#/entrar/CODE` link and "Vale até {data} às {hora}." (D-17, D-18, D-20).
- A friend opens the link or types the code (lowercase, spaces, hyphen or a whole pasted link all work), writes only a name and lands in the table. The feed gets one "{nome} entrou na mesa." (ACCS-03, D-16).
- Generating a new code revokes the old one, which then answers `invite_revoked` (D-19). Expired → `invite_expired` (410), unknown → `invite_not_found` (404), 7th player → `table_full` (409, D-22). Two concurrent joins for the 6th seat give exactly one 200 and one 409 (T-04-04).
- Only the GM seat manages invites: players get 403 `forbidden` and non-members get 404 `not_member` (T-04-02).
- `GET /api/invites/:code/preview` is public and answers exactly `tableName, gmName, status, expiresAt` (ACCS-02, tested on the sorted key set). The 31st request from one IP within 60 s on preview, join or device creation gets 429 `rate_limited` (T-04-01).
- S2: a one-line Skeleton while the preview loads, then "**Bea** convidou você para a mesa **A Sala Escura**." or the error card (expired with the date, full with the table name, unknown with the formatted code, 429, no connection). Focus follows UI-SPEC: from a link it goes to the name field (or to the button when the device already has a name), otherwise to the code field. "Voltar" shows only when the screen was opened without a link.

## Task Commits

1. **Task 1 (tracer): Mestre gera o convite e um amigo entra com código e nome**: `f5765d0` (feat)
2. **Task 2: Prévia, motivos de recusa, mesa cheia e limite de tentativas** (TDD)
   - RED: `7e5299a` (test). 8 server and 8 client tests failed as expected; the concurrent 6th-seat test already passed thanks to Task 1's transaction.
   - GREEN: `d35bda3` (feat)

The tracer gate re-ran Task 1's `<verify>` (core invite/seats, server join, desktop format, typecheck, lint). All green, so Task 2 went ahead.

## Test counts

- core: 33 passed (17 new: invite 15, seats 2)
- server: 34 passed (join 11, invites 8 new)
- desktop: 63 passed (format 6, JoinScreen 16 new)
- Total `npx vitest run`: 130 passed in 17 files. `check:pins`, `typecheck` and `lint` are green.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - PLAT-06] Dialog close label was English**
- **Found during:** Task 1 (first use of the shadcn Dialog)
- **Issue:** `components/ui/dialog.tsx` rendered `<span className="sr-only">Close</span>` (and a "Close" footer button), which screen readers would announce in English.
- **Fix:** both now use `strings.common.close` ("Fechar").
- **Files modified:** apps/desktop/src/components/ui/dialog.tsx, apps/desktop/src/strings.ts
- **Commit:** f5765d0

**2. [Rule 1 - Lint/React] InviteDialog set state inside an effect**
- **Found during:** Task 1 (`react-hooks/set-state-in-effect`)
- **Fix:** the fetching state moved into `InviteDialogBody`, mounted inside `DialogContent`. It starts in loading and only sets state in promise callbacks, so every opening reads the invite again.
- **Commit:** f5765d0

**3. [Rule 3 - Structure] Routes mounted in src/index.ts, not http/app.ts**
- The plan said "mount in app.ts". Since 01-01, routes and the auth gate live in `src/index.ts`, so `invites` is mounted there and the preview path was added to `isPublic`.

**4. [Test fix] JoinScreen join-error test**
- After the first submit the device exists, so S2 correctly swaps the name field for "Você vai entrar como Ana.". The final assertion now checks that line and the kept code instead of the name input.

### Notes

- `dayLabel` reads "Hoje"/"Ontem" from `strings.feed` (PLAT-06) instead of hard-coding them in `lib/format.ts`.
- `lib/format.ts` adapts `Utils/js/formatDate.js` from the Work vault (Intl only, fixed time zone dropped, as the plan asked). `formatFullDateTime` is built from parts, because ICU versions differ on the joiner ("," or "às").
- `getInvite` already returns `lastExpiredAt` and `playerCount`. Showing them in D1 ("O último convite venceu em…", vagas) is plan 01-05's job, as are copy buttons, "Gerar código novo" with confirmation, and "Revogar convite".

## Known Stubs

None. InviteDialog is an intentional first slice: 01-05 completes it, as recorded in its plan. No data path is mocked or empty.

## Deferred Issues

See `deferred-items.md`: `sheet.tsx` still has an English sr-only "Close", and `strings.test.ts` is not Prettier-formatted (pre-existing).

## Open for verification / UAT

- **Human check (Task 1 `<human-check>`) not run by the executor:** run `npm run build` + `npm run dev:server`. Window A creates a table → Convidar → Gerar convite. A private window B opens the link → S2 with the code filled in → name → table, and both feeds show "{nome} entrou na mesa.".
- **A3 in production:** the `ratelimits` binding works in miniflare. On the next `wrangler deploy` (author), confirm the Free plan accepts it. If it doesn't, the documented fallback is a Directory `rate_hits` table.
- **Backstop:** preview card with a 60-character table name and a 32-character GM name must wrap inside the 440px card. The text uses `min-w-0 break-words` in a flex row; confirm visually.

## Threat Flags

None beyond the plan's threat model. The only new public route is the preview, which T-04-01 covers.

## Self-Check: PASSED
