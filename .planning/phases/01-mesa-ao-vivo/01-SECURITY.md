---
phase: 01
slug: mesa-ao-vivo
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
created: 2026-12-17
---

# Phase 01 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Client → Worker (HTTP) | Desktop app and web build call `/api/*` with a Bearer device token | device token (secret), names, messages, invite codes |
| Client → Worker → TableRoom (WebSocket) | Socket upgrade with a one-time 60 s ticket, then server pushes | ticket (secret, single use), feed events, presence |
| Worker → Durable Objects | Directory and per-table TableRoom over RPC, SQLite inside each object | membership, seats, invite codes, messages |
| Webview → Tauri core (IPC) | Three fixed commands to the OS credential store | device token |
| Browser storage | Web build keeps the token in host-scoped localStorage | device token |
| Public internet → invite link | Anyone with a code can preview and join | table name, GM name, code |
| Supply chain / CI | npm, crates and GitHub Actions in a public repo | build artifacts, no secrets |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-01-01 | Spoofing | device token | high | mitigate | 32-byte random token, only SHA-256 hash stored, Bearer check + 401 (tokens.ts, devices.ts, auth.ts) | closed |
| T-01-02 | Elevation | snapshot IDOR | high | mitigate | membership check returns not_member/404 (TableRoom.ts); tables.test.ts | closed |
| T-01-03 | Tampering | SQL in Durable Objects | high | mitigate | all `sql.exec` parameterized; only interpolation is a constant column list | closed |
| T-01-05 | DoS | arbitrary `:tableId` | medium | mitigate | uuidSchema on every table route; CR-01 no-storage guard in TableRoom constructor | closed |
| T-01-06 | Info disclosure | onError | medium | mitigate | generic `{error:'internal'}`; log holds route, method and error class only (app.ts) | closed |
| T-01-07 | Tampering | duplicate tables | low | mitigate | Directory reservation + idempotent `init()`; tables.test.ts | closed |
| T-01-SC | Tampering | npm/cargo installs | high | mitigate | author approval + cooldown (01-DEPENDENCIES.md); `check:pins` in CI | closed |
| T-02-01 | Tampering | stored XSS (names) | high | mitigate | no innerHTML/dangerouslySetInnerHTML (lint ban); CSP `script-src 'self'` | closed |
| T-02-02 | Info disclosure | web token in localStorage | medium | mitigate | host-scoped key; CSP with no third-party origins | closed |
| T-02-03 | Tampering | shadcn-added packages | high | mitigate | every desktop dependency in the approved table; `check:pins` | closed |
| T-02-04 | DoS | local runner kills | low | mitigate | refuses a busy :8787, kills only its own process tree | closed |
| T-03-01 | Elevation | Tauri IPC | high | mitigate | `core:default` capability only, no plugin crates, 3 fixed commands | closed |
| T-03-02 | Info disclosure | CORS | high | mitigate | allowlist `http://tauri.localhost`, no credentials; cors.test.ts | closed |
| T-03-03 | Tampering | webview injection | high | mitigate | Tauri CSP `script-src 'self'`, connect-src limited to self/ipc/Worker | closed |
| T-03-04 | Spoofing | dev token vs prod | medium | mitigate | token key scoped by host (`device-token@host`) | closed |
| T-03-05 | Elevation | Tauri CVE-2026-42184 | high | mitigate | `tauri = "=2.13.0"` pinned, Cargo.lock matches | closed |
| T-03-06 | Info disclosure | public repo | medium | mitigate | `.env*`/`.dev.vars*` ignored, no secret files in history, CI `contents: read` | closed |
| T-03-07 | Tampering | unsigned installer | medium | accept | see Accepted Risks Log | closed |
| T-03-SC | Tampering | crates + Actions | high | mitigate | exact crate pins; actions in the approved table | closed |
| T-04-01 | Info disclosure | invite code enumeration | high | mitigate | 31^6 space; per-IP limit on preview/join/device; 4-field preview; invites.test.ts | closed |
| T-04-02 | Elevation | invite management by a player | high | mitigate | `checkInviteManager` on get/set/revoke; join.test.ts | closed |
| T-04-03 | Spoofing | predictable codes | high | mitigate | Web Crypto with rejection sampling; primary key + collision check | closed |
| T-04-04 | Tampering | overfill race | medium | mitigate | capacity check and insert in one `transactionSync`; join.test.ts | closed |
| T-04-05 | Tampering | duplicate join | low | mitigate | already-member path writes nothing | closed |
| T-04-06 | Repudiation | partial join | low | mitigate | room first, idempotent Directory upsert | closed |
| T-05-01 | Elevation | revoke/regenerate by a player | high | mitigate | `checkInviteManager`; invites.test.ts | closed |
| T-05-02 | Spoofing | old code after regenerate | medium | mitigate | revoke + insert in the same transaction; invites.test.ts | closed |
| T-05-03 | Info disclosure | invite message in chats | low | accept | see Accepted Risks Log | closed |
| T-06-01 | Elevation | forged role | high | mitigate | seat from the authenticated device + `can(seat, action)`; messages.test.ts | closed |
| T-06-02 | Spoofing | WS ticket replay | high | mitigate | 32-byte ticket, 60 s TTL, consumed in a transaction, bound to the seat; ws.test.ts | closed |
| T-06-03 | Info disclosure | token in URLs/logs | high | mitigate | only the ticket goes in the URL; token is header-only; ws.test.ts | closed |
| T-06-04 | Tampering | XSS via message | high | mitigate | text nodes only, lint ban, CSP; FeedItem.test.tsx with a literal `<script>` | closed |
| T-06-05 | Info disclosure | cross-table delivery | high | mitigate | broadcast iterates this room's sockets only; ws.test.ts | closed |
| T-06-06 | DoS | message flood | medium | mitigate | per-device write limit (60/60 s), 8,000-character cap, no client-side queue | closed |
| T-06-07 | Tampering | duplicate posts | low | mitigate | UNIQUE(seat_id, client_cmd_id), existing row returned | closed |
| T-06-08 | Tampering | malformed push | low | mitigate | `serverMessageSchema.safeParse` on every frame | closed |
| T-07-01 | Tampering | message rendering XSS | high | mitigate | `whitespace-pre-wrap` text nodes, no markdown/linkify, lint ban, CSP | closed |
| T-07-02 | DoS | long words/URLs | low | mitigate | `wrap-anywhere`; server length cap | closed |
| T-07-03 | DoS | large feed render | low | accept | see Accepted Risks Log | closed |
| T-08-01 | Info disclosure | GET /me/tables | high | mitigate | device id from the token, `WHERE device_id`; me.test.ts | closed |
| T-08-02 | Spoofing | rename to impersonate | medium | accept | see Accepted Risks Log | closed |
| T-08-03 | Tampering | rename payload | medium | mitigate | strict schema, control characters stripped, 1..32; me.test.ts | closed |
| T-09-01 | DoS | stale token loop | low | mitigate | one retry per 401, then forget device; TablesScreen.test.tsx | closed |
| T-09-02 | Info disclosure | table existence oracle | low | mitigate | same message for missing and forbidden; TableScreen.test.tsx | closed |
| T-10-01 | Info disclosure | presence to non-members | medium | mitigate | sockets accepted only after the ticket; per-room broadcast; presence.test.ts | closed |
| T-10-02 | Info disclosure | presence history | medium | mitigate | presence kept in memory only, no SQL or logs; presence.test.ts | closed |
| T-10-03 | DoS | ghost sockets | low | mitigate | stale close via alarm, alarm only while sockets exist, no timers | closed |
| T-10-04 | DoS | ping cost | low | accept | see Accepted Risks Log | closed |
| T-11-01 | Tampering | smoke data in production | low | accept | see Accepted Risks Log | closed |
| T-11-02 | Info disclosure | README/repo content | medium | mitigate | README has no tokens, secrets or personal data | closed |
| T-11-03 | DoS | smoke vs rate limits | low | accept | see Accepted Risks Log | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on count toward threats_open*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

Evidence with file and line numbers is in the auditor's report of 2026-12-17 (summarized here).

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-01 | T-03-07 | Phase 1 install is author-only from the public repo's CI artifact; paid signing is out of scope (PROJECT). The SmartScreen warning is documented in the README; the friends' install guide comes in Phase 3. | author (plan 01-03) | 2026-12-15 |
| AR-02 | T-05-03 | The invite message holds only table name, link, code and date by design (D-20); the GM can revoke at any time. | author (plan 01-05) | 2026-12-15 |
| AR-03 | T-07-03 | Phase 1 tables are small (well under ~500 messages); virtualization comes in Phase 2. | author (plan 01-07) | 2026-12-15 |
| AR-04 | T-08-02 | Friends-only tables; the role badge and "(você)" stay; names are not identity (seat ids are). | author (plan 01-08) | 2026-12-15 |
| AR-05 | T-10-04 | Pings are answered by the hibernation auto-response without waking the object; 2–7 users. | author (plan 01-10) | 2026-12-15 |
| AR-06 | T-11-01 | Each smoke run creates one throwaway table and two throwaway devices visible only to themselves; no cleanup endpoint in Phase 1. | author (plan 01-11) | 2026-12-15 |
| AR-07 | T-11-03 | One smoke run stays well under the 30/60 s per-IP and 60/60 s per-device limits. | author (plan 01-11) | 2026-12-15 |

*Accepted risks do not resurface in future audit runs.*

### Informational (non-blocking, from the audit)

- **T-04-03 edge case:** `releaseInviteCode` in `finally` (tables.ts) deletes the Directory row whenever `setInvite` does not return ok. If the room commits but the RPC fails on the way back, the room keeps a code the Directory no longer maps; it answers invite_not_found and could in theory be issued again. Not a spoofing path (join resolves through the Directory). Backlog.
- **REVIEW IN-03:** no `webSocketMessage` handler and no limit on inbound frames, so a seated member can keep the room awake. DoS residual next to T-06-06/T-10-04. Backlog (Phase 2 touches the socket protocol).
- **REVIEW IN-01:** `normalizeName` keeps `\p{Cf}` (bidi and zero-width characters). Related to AR-04. Backlog.
- **REVIEW IN-06:** GitHub Actions pinned to mutable `@vN` tags; SHA pinning would be stronger. Backlog.

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-17 | 51 | 51 | 0 | gsd-security-auditor (ASVS L1, block_on high) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-17
