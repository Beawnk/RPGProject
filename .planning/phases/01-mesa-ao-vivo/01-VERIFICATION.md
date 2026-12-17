---
phase: 01-mesa-ao-vivo
verified: 2026-12-17T20:48:00Z
status: passed
score: 5/5 roadmap success criteria verified; 126/130 plan must-have truths verified (4 backstop layout truths insufficient_spec)
behavior_unverified: 0
overrides_applied: 0
deferred:

  - truth: "IN-02: snapshot and broadcast ignore the events.audience column (every Phase 1 message is audience 'table', so nothing leaks today)"
    addressed_in: "Phase 2"
    evidence: "Phase 2 SC1: 'um terceiro participante não a recebe ao vivo nem ao carregar o histórico, e um teste automático confere o que o servidor envia a cada assento'; Foundations: single visibleTo(record, seat) chokepoint on every outbound path"

  - truth: "IN-05: installers built in Phase 1 carry no updater"
    addressed_in: "Phase 3"
    evidence: "Phase 3 SC4: 'o app se atualiza sozinho da versão instalada para a seguinte'; Cross-cutting: 'Friends install only from Phase 3 on, so the first build they receive already carries the updater'"
human_verification:

  - test: "Na versão web (ou no app), abrir o convite de uma mesa com nome de 60 caracteres sem espaço, criada por um mestre com nome de 32 caracteres sem espaço"
    expected: "O cartão de prévia (440px) quebra os dois nomes dentro do cartão, sem rolagem horizontal (01-04 backstop)"
    why_human: "Truth marcada verification: backstop; jsdom não calcula layout e nenhum teste ou checklist registrado observou o caso"

  - test: "Na mesa, o mestre envia uma narração de 8.000 caracteres e outra com uma URL de 300 caracteres sem espaço"
    expected: "As duas ficam dentro da coluna de 720px, texto inteiro visível, sem rolagem horizontal (01-07 backstop)"
    why_human: "Backstop de layout; a classe wrap-anywhere existe em MessageItem.tsx, mas presença de classe não prova o resultado visual"

  - test: "Um participante com nome de 32 caracteres sem espaço manda uma mensagem"
    expected: "O nome quebra no cabeçalho da mensagem sem empurrar o horário para fora da coluna (01-07 backstop)"
    why_human: "Backstop de layout; só observável num navegador real"

  - test: "Com o mesmo participante de nome de 32 caracteres sem espaço, olhar a lista de participantes (barra lateral de 280px e o Sheet abaixo de 1024px)"
    expected: "O nome fica numa linha só, com reticências (01-10 backstop)"
    why_human: "Backstop de layout; truncate + min-w-0 existem em ParticipantRow.tsx, mas o resultado depende do layout real"

  - test: "Proibição 01-02 (test-tier, sinalizada): decidir se basta a observação em produção ou se entra um teste de regressão para apps/desktop/public/_headers"
    expected: "Versão web não carrega script, fonte, rastreador ou analytics de terceiros; CSP só permite a própria origem. Hoje, em produção, o cabeçalho é default-src 'self'; script-src 'self'; connect-src 'self'; ... (observado por curl em 2026-12-17)"
    why_human: "unverified-prohibition — human review recommended: a proibição é verification: test, mas nenhum teste automatizado lê public/_headers nem a CSP servida pelo Worker; a observação de hoje não impede regressão"
---

# Phase 1: Mesa ao vivo — Verification Report

**Phase Goal:** O mestre cria uma mesa, convida um amigo por código e os dois trocam narração e ações ao vivo, um no app instalado e outro no navegador, pelo servidor publicado.
**Verified:** 2026-12-17T20:48:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

> **MVP-mode format note (warning, not a gap):** ROADMAP marks Phase 1 `Mode: mvp`, but the goal is a pt-BR narrative sentence, not the "As a …, I want to …, so that …." user story (`user-story.validate` → `valid: false`). The flow in the goal is unambiguous, so the User Flow Coverage below is derived from it directly. If the author wants the MVP tooling to stay strict for Phase 2+, the goal can be rewritten via `/gsd mvp-phase`.

## User Flow Coverage

Flow derived from the goal: «O mestre cria uma mesa, convida um amigo por código e os dois trocam narração e ações ao vivo, um no app instalado e outro no navegador, pelo servidor publicado.»

| Step | Expected | Evidence | Status |
|------|----------|----------|--------|
| Mestre cria a mesa | App gives a name, creates table, creator seated as GM | `routes/CreateScreen.tsx` → `api.createTable` → `POST /api/tables` (`http/routes/tables.ts:19`) → `TableRoom.init` (gm seat + `table.created`); `tables.test.ts` "creates a table and seats the creator as the GM" | ✓ |
| Gera convite (código + link) | 6-char code, link `<web origin>/#/entrar/CODE`, 7 days | `InviteDialog.tsx`, `invite/link.ts`, `Directory.allocateInviteCode` (CSPRNG + rejection sampling), `TableRoom.setInvite` (`INVITE_TTL_MS`); `join.test.ts` "valid code that lasts exactly 7 days" | ✓ |
| Amigo entra só com código e nome | No email/password; reasons in pt-BR when refused | `JoinScreen.tsx` → `POST /api/invites/:code/join` → `TableRoom.join` (transactional capacity check); `createDeviceSchema.strict()`; `errorText: Record<ErrorCode,…>`; tests in `invites.test.ts`, `join.test.ts`, `JoinScreen.test.tsx` | ✓ |
| Trocam narração e ações ao vivo | Message shows for both without reload; online list | `Composer` → `POST /messages` → `TableRoom.postMessage` (insert then `broadcast`) → `socket.ts` (ticketed WS, schema-validated) → `eventsReceived` → `FeedList`; presence via `refreshPresence` → `ParticipantsPanel`; `ws.test.ts`, `messages.test.ts`, `presence.test.ts` | ✓ |
| Um no app instalado, outro no navegador, servidor publicado | Same Worker for both; production build | `PRODUCTION_SERVER_URL` single source; Tauri CSP/connect-src; CORS for `http://tauri.localhost`; production `GET /api/health` → `{"ok":true}` and SPA `lang="pt-BR"` (curl, 2026-12-17); human UAT 01-11 Task 2 | ✓ |

## Goal Achievement

### Observable Truths (ROADMAP success criteria — the contract)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Mestre cria mesa com nome e gera convite (código e link) que expira e pode ser revogado; convite vencido ou revogado não deixa entrar e explica o motivo em pt-BR | ✓ VERIFIED | `inviteStatus` (revoked > expired > full), `TableRoom.join` maps to `invite_expired`/`invite_revoked`/`table_full`; `revokeInvite` keeps seats. Passing tests: `invites.test.ts` "reports an expired invite, and join answers 410", "revokes the active code: join answers 410 invite_revoked, seated players stay"; `JoinScreen.test.tsx` "explains an expired invite with its date", "explains revoked, full and unknown codes". pt-BR copy in `strings.ts:218-234`. Production: unknown code → `{"error":"invite_not_found"} 404` |
| 2 | Amigo entra só com código e nome, sem e-mail/senha, e continua o mesmo participante depois de fechar e reabrir | ✓ VERIFIED | `createDeviceSchema` is `.strict()` (only `displayName`); `tables.test.ts` "rejects an extra field such as email or password"; no PII column in `migrations.ts`. Identity: browser token in `localStorage` keyed by host (`browser.test.ts`), Tauri token in Credential Manager via `token_get/set/clear` (`lib.rs`, `tauri.test.ts`); 401 handling clears token (01-09). Reopen behavior observed by humans: author (installed app) and friend (browser) kept identity — 01-11 Task 2 item 5d, commit 8c5fc30 |
| 3 | Mestre publica narração e jogador publica ação; aparece na hora para os dois, sem recarregar; cada um vê quem está online | ✓ VERIFIED | `can()` gm→narration, player→action/speech; insert-before-broadcast; client socket-first-then-snapshot merge by seq. Passing tests: `messages.test.ts` role checks + idempotency, `ws.test.ts` "delivers a GM narration to every socket of the table, and nothing to another table", `presence.test.ts` "pushes who is online to every socket", `socket.test.ts` CR-51/CR-52 ordering. Production smoke (12 steps incl. narration→player, action→GM, presence) reported passing; human UAT 5c |
| 4 | App instalado (build de produção) e versão web abrem a mesma mesa no servidor publicado, todo texto em pt-BR | ✓ VERIFIED | Same `apps/desktop/dist` for `tauri build` (`frontendDist ../dist`) and Worker assets; `tauri.conf.json` CSP connect-src = self + ipc + `https/wss://rpgmesa.bsineleck.workers.dev` (enforced by `config.test.ts`); CORS allows only `http://tauri.localhost` (`cors.test.ts`); NSIS `PortugueseBR`, `currentUser`; `errorText` typed `Record<ErrorCode,…>`; lint bans literal JSX text. Production curl: health ok, `<html lang="pt-BR">`, `<title>Mesa de RPG</title>`. Human UAT 5e: no English or error code seen |
| 5 | Teste em dois computadores: amigo iniciante, pela web e sem ajuda, entra pelo código e manda a primeira ação | ✓ VERIFIED (human-observed) | 01-11 Task 2 (blocking human checkpoint): friend joined by the invite link in the browser on his own computer, sent the first action without help ("Funcionou muito bem"), live both ways, online list right. Recorded in 01-11-SUMMARY and confirmed by orchestrator |

**Score:** 5/5 roadmap success criteria verified (0 present-but-behavior-unverified).

### Plan must-haves (merged, 130 truths across 01-01..01-11)

| Group | Result | Notes |
|-------|--------|-------|
| Server/API truths (01-01, 01-04, 01-05, 01-06, 01-08, 01-10) | Verified | Each maps to a named passing workerd test (`tables`, `devices`, `invites`, `join`, `messages`, `ws`, `presence`, `me`, `unknown-table`, `cors`, `onerror` suites) plus code inspection of `TableRoom.ts`, routes and core |
| Client/UI behavior truths (01-02, 01-04..01-10) | Verified | jsdom tests (`CreateScreen`, `JoinScreen`, `StartGate`, `TableScreen`, `TablesScreen`, `Composer`, `FeedList`, `FeedItem`, `MessageItem`, `InviteDialog`, `NameDialog`, `ParticipantsPanel`, `ConnectionBanner`, `socket`, `heartbeat`, `tableSlice`, `identitySlice`) |
| Tooling/config truths (D-21, D-24, D-26, D-29, CI) | Verified | `check:pins` ok (4 manifests), `typecheck` ok, `lint` ok, Vitest 5.1.2 + `@cloudflare/vitest-plugin` 1.11.1; `wrangler.jsonc` name `rpgmesa`, both DOs `storage: sqlite`; `ci.yml` runs pins/typecheck/lint/build/vitest on ubuntu and uploads the NSIS artifact from windows-latest with no secrets |
| Author-action truths (D-27 push, D-28 deploy) | Verified | Production Worker answers; CI holds no Cloudflare token; orchestrator confirms author deploy (version 427caf57) |
| 01-10 timing truths ("older than 60 s", "reconnects when no pong within 10 s") | Verified against amended contract | Superseded by later in-phase quick-task must-haves with the author's decision: 261217-hfx (`PRESENCE_STALE_MS = 150000`, sweep alarm timed by `nextSweepAt`) and 261217-ne4 (`MAX_MISSED_PONGS = 2`, `WS_CONNECT_TIMEOUT_MS = 10000`, 3 s grace). UI-SPEC lines 348, 368-370 updated. Intent (silent sockets dropped, dead link reconnects) holds; tests `presence.test.ts` T-10-03 and `socket.test.ts` "tolerates one ping without a pong and reconnects after two" pass |
| Backstop: 8.100 pasted → counter + Enviar disabled (01-06) | Verified | `Composer.test.tsx:183-188` asserts "8.100 / 8.000 · 100 acima do limite" and the text kept whole |
| Backstop layout truths (01-04 preview card, 01-07 long narration/URL, 01-07 long name header, 01-10 participant ellipsis) | ⚠️ insufficient_spec | Overflow classes present (`wrap-anywhere`, `break-words`, `truncate min-w-0`), but no test or recorded observation; routed to Human Verification items 1-4 |

### Prohibitions (must-NOT)

| Plan | Prohibition | Tier | Disposition |
|------|-------------|------|-------------|
| 01-01 | No email/password/phone/personal data beyond display name | test | Enforced: `.strict()` schema + `tables.test.ts` extra-field rejection; schema has no such column |
| 01-02 | No raw error codes/HTTP text/English to the user | test | Enforced: `strings.test.ts` + `Record<ErrorCode,…>` compile check + lint rule |
| 01-02 | Web version loads no third-party scripts/fonts/trackers; CSP self only | test | **Flagged — unverified-prohibition, human review recommended.** Holds today (production CSP header observed; `index.html` and `index.css` have no external URL), but no automated test reads `public/_headers` or the served CSP |
| 01-03 | Installed webview reaches only the app's Worker | test | Enforced: `config.test.ts` "connect-src reaches only self, IPC and the PRODUCTION_SERVER_URL host" |
| 01-04 | Code holder learns only tableName, gmName, status, expiresAt | test | Enforced: `invites.test.ts` "answers … with exactly tableName, gmName, status and expiresAt"; `TableRoom.preview` reads nothing else |
| 01-10 | No presence history anywhere | test | Enforced: `presence.test.ts` "never writes presence to the event log" (also checks no presence/online table in `sqlite_master`); `refreshPresence` has no SQL and the only `console.*` in the server is the onError fingerprint |
| 01-11 | No raw codes/English during the two-computer test | judgment | Resolved by human: UAT item 5e "None reported" |

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `apps/server/src/rooms/TableRoom.ts` (593 lines) | ✓ VERIFIED | init/invite/join/postMessage/ticket/fetch/presence/alarm, all wired from routes |
| `apps/server/src/rooms/Directory.ts`, `migrations.ts` | ✓ VERIFIED | devices (token hash only), reservations, memberships, invite codes |
| `apps/server/src/http/routes/{tables,invites,devices,me}.ts`, `index.ts` gate | ✓ VERIFIED | Public routes limited to health, device create, preview, ws upgrade (ticketed); production `POST /api/tables` unauthenticated → 401 |
| `packages/core/src/*` (invite, messages, presence, seats, commands, errors, text) | ✓ VERIFIED | Pure rules used by server and client |
| `apps/desktop/src/services/socket.ts`, `api.ts`, `store/tableSlice.ts` | ✓ VERIFIED | Ticketed WS, schema validation, table-scoped merges |
| `apps/desktop/src/routes/*`, `features/*` | ✓ VERIFIED | Create/Join/Tables/Table screens, Composer, Feed, Invite, Participants, Connection |
| `apps/desktop/src/platform/{tauri,browser,index}.ts`, `src-tauri/src/lib.rs` | ✓ VERIFIED | Host-scoped token storage (keyring / localStorage) |
| `apps/desktop/src-tauri/tauri.conf.json`, `capabilities/default.json` | ✓ VERIFIED | `core:default` only, CSP set, NSIS per-user pt-BR |
| `scripts/smoke.mjs`, `README.md`, `.github/workflows/ci.yml` | ✓ VERIFIED | 12-step smoke; README links the live version |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `Composer.tsx` | `POST /api/tables/:id/messages` | `api.postMessage` + `eventsReceived({tableId,…})` | WIRED |
| `TableRoom.postMessage` | all sockets of the table | `broadcast` after INSERT | WIRED |
| `socket.ts` | `/api/tables/:id/ws?t=ticket` | `wsTicket()` then `serverMessageSchema` → store | WIRED |
| `TableScreen.tsx` | socket + snapshot | `connectTable(tableId)` effect, `openTable` thunk | WIRED |
| `TableRoom.refreshPresence` | `ParticipantsPanel` | `{type:'presence'}` → `presenceChanged` → `state.table.online` | WIRED |
| `JoinScreen.tsx` | `POST /api/invites/:code/join` | `joinInvite` with `extractInviteCode` (same core fn as server) | WIRED |
| `InviteDialog.tsx` | invite GET/POST/DELETE | `getInvite`/`createInvite`/`revokeInvite` | WIRED |
| `platform/tauri.ts` | Credential Manager | `invoke('token_get'/'token_set'/'token_clear')` → `lib.rs` | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| `FeedList` | `state.table.events` | snapshot `SELECT … FROM events ORDER BY seq` + WS pushes | Yes | ✓ FLOWING |
| `ParticipantsPanel` | `seats`, `online` | `seats` table + live socket attachments | Yes | ✓ FLOWING |
| `TablesScreen` | my tables | `Directory.listTables(deviceId)` | Yes | ✓ FLOWING |
| `InviteDialog` | invite state | `TableRoom.getInvite` (invites table) | Yes | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Full local gate | `npm run check:pins && npm run typecheck && npm run lint` | all exit 0 | ✓ PASS |
| Whole suite (run once) | `npx vitest run` | 49 files, 400 tests passed | ✓ PASS |
| Deployed Worker alive | `curl --max-time 20 …/api/health` | `{"ok":true}` | ✓ PASS |
| Deployed SPA in pt-BR | `curl …/` | `<html lang="pt-BR">`, `<title>Mesa de RPG</title>` | ✓ PASS |
| Auth gate in production | `curl -X POST …/api/tables` | 401 | ✓ PASS |
| pt-BR-translatable refusal | `curl …/api/invites/ZZZZZZ/preview` | `{"error":"invite_not_found"}` 404 | ✓ PASS |
| Web CSP in production | `curl -I …/` | `default-src 'self'; … connect-src 'self'; frame-ancestors 'none'` | ✓ PASS |
| `smoke:prod` / `smoke:local` | not run (writes to production / starts wrangler) | reported passing by orchestrator after deploy 427caf57 | ? SKIP |

### Probe Execution

No `scripts/*/tests/probe-*.sh` exist and no plan declares one. Step 7c: not applicable.

### Requirements Coverage

| Requirement | Source Plans | Description | Status | Evidence |
|-------------|--------------|-------------|--------|----------|
| ACCS-02 | 01-04, 01-05, 01-11 | Convite por link/código que expira e pode ser revogado | ✓ SATISFIED | SC1 evidence |
| ACCS-03 | 01-01, 01-04, 01-08, 01-11 | Entrar só com nome de exibição | ✓ SATISFIED | SC2 evidence |
| ACCS-04 | 01-02, 01-03, 01-09, 01-11 | Mesma identidade ao reabrir (cofre do sistema) | ✓ SATISFIED | keyring commands + host-scoped storage + human UAT 5d |
| ACCS-07 | 01-10, 01-11 | Ver quem está online | ✓ SATISFIED | presence tests + panel + UAT 5c |
| FEED-01 | 01-06, 01-07, 01-11 | Mestre publica narração | ✓ SATISFIED | messages/ws tests |
| FEED-02 | 01-06, 01-07, 01-11 | Jogador publica ação ou fala | ✓ SATISFIED | messages tests, Composer toggle |
| FEED-07 | 01-06, 01-07, 01-10, 01-11 | Mensagens aparecem sem recarregar | ✓ SATISFIED | ws tests, socket/slice tests, smoke, UAT |
| PLAT-03 | 01-02, 01-03, 01-11 | Mesmo app no navegador como plano B | ✓ SATISFIED | Worker serves same dist; friend played in browser |
| PLAT-06 | 01-01, 01-02, 01-03, 01-11 | Todo texto em pt-BR | ✓ SATISFIED | error map, lint rule, NSIS pt-BR, UAT 5e |

No orphaned requirements: REQUIREMENTS.md maps exactly these 9 IDs to Phase 1.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (repo `apps/`, `packages/`, `scripts/`) | — | TBD/FIXME/XXX/TODO/HACK | none | Only matches are the "XXX-XXX" code format and test placeholder constants |
| server/core | — | `Math.random` | none | All randomness via `crypto.getRandomValues` |

Open review Info findings (not blocking any success criterion):

- IN-01 (bidi/invisible characters kept in names/text), IN-03 (no `webSocketMessage` handler / inbound frame limit), IN-04 (unknown `/api` route answers `table_not_found`), IN-06 (Actions pinned to major tags), IN-07 (keyring calls on main thread), IN-08 (`quote()` in with-local-worker), IN-09 (no CHECK on `seats.kind`), IN-51, IN-52, IN-54..IN-57 (client hygiene). ℹ️ Info — none breaks a criterion; worth a backlog note.
- IN-02 and IN-05 are deferred to Phases 2 and 3 (see frontmatter).
- IN-53 fixed by 60365de.

### Human Verification Required

#### 1. Prévia do convite com nomes longos

**Test:** Abrir o convite de uma mesa com nome de 60 caracteres sem espaço, criada por um mestre com nome de 32 caracteres sem espaço.
**Expected:** O cartão (440px) quebra os dois nomes por dentro, sem rolagem horizontal.
**Why human:** Truth de layout marcada `backstop`; jsdom não mede layout e nada registrado observou o caso.

#### 2. Narração longa e URL sem espaço

**Test:** O mestre envia uma narração de 8.000 caracteres e outra com uma URL de 300 caracteres sem espaço.
**Expected:** Tudo dentro da coluna de 720px, texto inteiro visível, sem rolagem horizontal.
**Why human:** Mesmo motivo; só o navegador real mostra.

#### 3. Nome de 32 caracteres no cabeçalho da mensagem

**Test:** Um participante com nome de 32 caracteres sem espaço manda uma mensagem.
**Expected:** O nome quebra sem empurrar o horário para fora da coluna.
**Why human:** Backstop de layout.

#### 4. Nome de 32 caracteres na lista de participantes

**Test:** Com esse participante, ver a barra lateral (≥1024px) e o Sheet (<1024px).
**Expected:** Nome numa linha só, com reticências.
**Why human:** Backstop de layout.

#### 5. Proibição da CSP da versão web (sinalizada)

**Test:** Decidir se a observação de hoje basta ou se entra um teste que confira `apps/desktop/public/_headers` (CSP só `'self'`, sem origem de terceiros).
**Expected:** Nenhum script, fonte, rastreador ou analytics de terceiros na versão web.
**Why human:** `unverified-prohibition — human review recommended`: a proibição é de nível `test`, mas não há teste automatizado; a CSP de produção foi observada correta por curl em 2026-12-17.

### Gaps Summary

No blocking gaps. All 5 roadmap success criteria and all 9 requirement IDs are backed by code that is present, wired and exercised by 400 passing tests. The deployed Worker answers, and the two-computer test with a beginner friend was observed and recorded by the author. Status is `human_needed` for two reasons. First, four plan-level layout truths tagged `backstop` (long names and long text) have no test and no recorded observation; checking them takes about 5 minutes in the browser. Second, the web-CSP prohibition holds in production but has no regression test. Separately, as a warning: the MVP-mode goal is not in user-story format.

---

_Verified: 2026-12-17T20:48:00Z_
_Verifier: Claude (gsd-verifier)_
