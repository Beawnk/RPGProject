---
phase: 01-mesa-ao-vivo
plan: 05
subsystem: invites
tags: [invite, revoke, clipboard, alert-dialog, react, d1, pt-br, durable-objects]
status: complete

requires:
  - "01-04: TableRoom invites table, setInvite/getInvite (lastExpiredAt, playerCount), checkInviteManager, GET/POST /api/tables/:tableId/invite, InviteDialog first slice, lib/format.ts, inviteLink"
provides:
  - "TableRoom.revokeInvite(deviceId, now) -> { revoked } (GM only, idempotent, seats untouched)"
  - "DELETE /api/tables/:tableId/invite -> 200 { revoked } | 403 forbidden | 404 not_member"
  - "core revokeResultSchema / RevokeResult; api.revokeInvite; apiFetch accepts DELETE"
  - "lib/clipboard.ts copyText(text): Promise<boolean>"
  - "features/invite/CopyButton.tsx (Copiado! 2 s + aria-live, onFallback/onCopied)"
  - "features/invite/ConfirmInviteAction.tsx (AlertDialog wrapper, destructive | primary)"
  - "D1 complete: copy code/link/message, validity, seats, last-expired line, Gerar código novo and Revogar convite with confirmation, inline error keeping previous state"
  - "CSS token --destructive-strong-foreground (#ffffff) for the destructive confirm button"
affects: [01-06, 01-07, 01-08]

actuals:
  tokens: 12500     # chars/4 over the realized diff (~38.1k chars) + this SUMMARY
  tasks: 2
  commits: 4        # 64bd021, 1ef2984, 2e8ac56 + final docs commit

tech-stack:
  added: []
  patterns:
    - "Clipboard never throws to the UI: copyText returns false and the caller selects the related text (code block via Range, link Input via select(), message via a read-only Textarea) and shows the Ctrl+C hint"
    - "Copy feedback timer keyed on a run counter in an effect, so a second copy restarts the 2 s window and the effect cleanup clears it on unmount"
    - "The active-invite view is keyed by code, so a regenerated code starts with fresh copy feedback and no fallback hint"
    - "Every invite change goes through ConfirmInviteAction (AlertDialogTrigger asChild around the footer button)"

key-files:
  created:
    - apps/desktop/src/lib/clipboard.ts
    - apps/desktop/src/lib/clipboard.test.ts
    - apps/desktop/src/features/invite/CopyButton.tsx
    - apps/desktop/src/features/invite/ConfirmInviteAction.tsx
    - apps/desktop/src/features/invite/InviteDialog.test.tsx
  modified:
    - apps/server/src/rooms/TableRoom.ts
    - apps/server/src/http/routes/tables.ts
    - apps/server/test/invites.test.ts
    - packages/core/src/invite.ts
    - apps/desktop/src/services/api.ts
    - apps/desktop/src/strings.ts
    - apps/desktop/src/index.css
    - apps/desktop/src/features/invite/InviteDialog.tsx
    - apps/desktop/src/routes/TableScreen.tsx

key-decisions:
  - "Revoke answers 200 { revoked: false } when nothing is active (an expired invite is not 'active', so it stays 'expired' in the preview instead of turning into 'revoked')"
  - "After a successful revoke the dialog switches to the 'Gerar convite' state locally (invite null, playerCount kept) instead of a second GET"
  - "When copying the invite message fails, a read-only Textarea with the message appears already selected, since the message has no visible text to select otherwise"
  - "The copied code is the formatted XXX-XXX form; the join path already normalizes the hyphen"

requirements-completed: [ACCS-02]

duration: 9min
completed: 2026-12-17
---

# Phase 1 Plan 05: O mestre controla o convite Summary

**The GM can cancel a leaked invite (the code and link answer `invite_revoked` right away, seated friends stay), generate a fresh 7-day code in one confirmed action, and copy the code, the link or a ready message for Discord/WhatsApp. D1 shows until when the invite is valid, how many of the 6 player seats are taken and when the last invite expired. Copy falls back to selecting the text when the clipboard is unavailable.**

## Performance

- **Duration:** 9 min
- **Started:** 2026-12-17T01:41Z
- **Completed:** 2026-12-17T01:49Z
- **Tasks:** 2 (tracer + TDD)
- **Files modified:** 14

## Accomplishments

- `DELETE /api/tables/:tableId/invite`: GM only (403 `forbidden` for a player, 404 `not_member` for a stranger), idempotent (`{ revoked: false }` the second time). After it, preview says `revoked` and join answers 410 `invite_revoked`; the player already seated is still in the snapshot (D-18, T-05-01).
- D1 footer: outline "Gerar código novo" (RefreshCw) and text-destructive "Revogar convite" (Ban), each behind an AlertDialog with the UI-SPEC copy. The revoke confirm button uses `bg-destructive-strong` with the new white foreground token.
- D1 with an active invite: code block + "Copiar código", read-only link + "Copiar link", full-width secondary "Copiar mensagem de convite" with the exact approved message, "Vale até {data} às {hora}.", "{n} de 6 vagas de jogador ocupadas." or the full-table sentence.
- D1 without an invite: "O último convite venceu em {data}." above the explanation when the last one expired.
- Copy feedback: Check + "Copiado!" for 2 s and a polite live region, no toast. Clipboard failure selects the related text and shows "Não deu para copiar automaticamente. Selecione o texto e use Ctrl+C."
- Generate/revoke failure shows "Não foi possível atualizar o convite. Tente de novo." above the footer and keeps the previous invite on screen.

## Task Commits

1. **Task 1 (tracer): Mestre revoga o convite e o código para de funcionar na hora**: `64bd021` (feat)
2. **Task 2: Gerar código novo, copiar código/link/mensagem, validade e vagas** (TDD)
   - RED: `1ef2984` (test). The suite failed to load (`@/lib/clipboard` did not exist yet).
   - GREEN: `2e8ac56` (feat). All 13 dialog tests passed.

Tracer gate: Task 1's `<verify>` (server invites, desktop suite, typecheck, lint) re-ran green after the commit, so Task 2 went ahead. The project is in interactive mode, but the orchestrator set human checks as non-blocking for this run (see manual checks below).

## Test counts

- server: 38 passed (invites 12, 4 new: revoke + seat kept, forbidden/not_member, idempotent, new code after revoke)
- desktop: 79 passed (InviteDialog 13 new, clipboard 3 new)
- core: 33 passed
- Total `npx vitest run`: 150 passed in 19 files (was 130). `check:pins`, `typecheck` and `lint` are green.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] InviteDialog needed the table name**
- **Found during:** Task 2 (invite message needs `{mesa}`)
- **Fix:** `InviteDialog` takes a `tableName` prop; `TableScreen.tsx` passes `table?.name ?? ""`.
- **Files modified:** apps/desktop/src/routes/TableScreen.tsx (not in the plan's file list)
- **Commit:** 2e8ac56

**2. [Rule 2 - Token convention] White text on the destructive button as a token**
- The plan asked for "white text token"; none existed. Added `--destructive-strong-foreground: #ffffff` and its `@theme` color in `index.css` (UI-SPEC: white over `#B4232A`).
- **Commit:** 64bd021

**3. [Rule 3 - Structure] Revoke response schema in core**
- `revokeResultSchema` lives in `packages/core/src/invite.ts` next to the other invite schemas, so the client parses the DELETE answer like every other response. `apiFetch`'s `Method` now includes `DELETE`.
- **Commit:** 64bd021

**4. [Rule 2 - Usability] Fallback for "Copiar mensagem de convite"**
- The plan says the related text gets selected on failure, but the message has no visible text. On failure a read-only Textarea with the message appears, focused and selected.
- **Commit:** 2e8ac56

### Extra tests

- `lib/clipboard.test.ts` (true on success, false on rejection, false with no clipboard API) was not in the plan; it pins the A2 fallback contract.

## Manual checks pending

- **Task 1 `<human-check>`** (not run by the executor): `npm run build` + `npm run dev:server`. GM opens "Convidar", clicks "Revogar convite", confirms, and the dialog returns to "Gerar convite". In another browser the old link shows "Este convite foi cancelado. Peça um código novo para quem mestra a mesa." in the preview card.
- **A2 in the installed app:** confirm `navigator.clipboard.writeText` works at `http://tauri.localhost` in the NSIS build. If it doesn't, the fallback (selection + Ctrl+C hint) is what friends will see.
- **Layout:** the "Copiar código" button beside the code block and the two footer buttons at 480px width; check that nothing wraps awkwardly.

## Known Stubs

None.

## Deferred Issues

None new. `deferred-items.md` entries from 01-04 (`sheet.tsx` English "Close", `strings.test.ts` formatting) are untouched.

## Threat Flags

None beyond the plan's threat model. The new DELETE route sits behind the `/api` device gate and checks `can(seat, 'invite:manage')` (T-05-01, tested). T-05-02 (old code after regenerate) is covered by the 01-04 test and the new "new code after revoke" test.

## Self-Check: PASSED
