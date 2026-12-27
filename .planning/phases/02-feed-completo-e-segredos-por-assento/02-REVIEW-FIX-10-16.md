---
phase: 02-feed-completo-e-segredos-por-assento
fixed_at: 2026-12-27
review_path: .planning/phases/02-feed-completo-e-segredos-por-assento/02-REVIEW-10-16.md
findings_in_scope: 5
fixed: 3
skipped: 2
status: partial
---

# Phase 2: Code Review Fix Report (plans 02-10 to 02-16)

Each fix has a test that failed before it.

| Finding | Result | Commit |
|---------|--------|--------|
| WR-01, read cursor never sent again | Fixed: goes again every 30 s while the Conversa is mounted, stops on a final refusal, and is sent at once when the window is hidden or closed (`keepalive`). One that fails while the list is leaving the screen is still lost | 8292af9 |
| WR-02, original text could not be saved again | Fixed: "Salvar" also compares with what the message says now | c033a04 |
| IN-02, focus taken back on every render | Fixed in both dialogs, `lib/focusAndSelect.ts` | 8265688 |
| IN-01, code active in the room and released in the Directory | Not fixed: already in the backlog of the Phase 1 review (vault board); it opens nothing | — |
| IN-03, no explanation when the only table moved | Not fixed: as the UI-SPEC asks; accounts replace this flow in Phase 3.1. It probably explains item 5.6 of the test, not confirmed | — |
