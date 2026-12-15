# Feature Research

**Domain:** Narrative-first virtual tabletop (VTT) + play-by-post (PbP) app for a small friends-only group, mostly beginners, human GM in v1, optional AI GM in v2
**Researched:** 2026-12-15
**Confidence:** MEDIUM. Competitor feature claims come from official docs/help centers and vendor pages via web search, some cross-checked across two sources (Foundry roll modes, Roll20 safety tools, Owlbear hidden rolls, Demiplane tooltips, AI Dungeon context layers, Storium nudges). The table stakes / differentiator / anti-feature calls are opinionated judgment applied to PROJECT.md scope, not market data.

---

## How to read this file

The product is **not** a general VTT. It is a **theater-of-the-mind table** (closer to Alchemy RPG + Storium + a Discord dice bot than to Roll20/Foundry), built around five things the vault already proved: a narration feed, dice nobody can forge, system sheets, GM secrets, and a session journal. "Table stakes" below means table stakes **for this scope and this audience** (beginner friends, live + async). It does not mean "what Roll20 has". Most of Roll20/Foundry's feature surface (maps, tokens, fog, lighting, macros, compendiums) is deliberately an anti-feature here.

Complexity scale: **LOW** (days), **MEDIUM** (1-2 weeks for a solo junior/mid dev learning Rust), **HIGH** (multi-week, needs its own phase and probably its own research).

---

## Feature Landscape

### Table Stakes (Users Expect These)

Without these, the group drifts back to Discord + a dice bot.

#### A. Table, identity, roles

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Create a table (campaign) and invite by link/code | Every VTT and PbP host (Roll20, Foundry, Owlbear, Alchemy, Storium) joins players by link. Friends will not fill out a sign-up form. | LOW-MEDIUM | The code identifies the table. The player still needs a **durable identity** for async (come back tomorrow on the same or another device). Minimum: display name + device-bound token created on first join, plus a "recovery code" or optional email magic link to sign in on a second machine. Do not ship "anyone with the link is anonymous every time": async breaks without it. |
| Roles: GM and Player, enforced by the server | Every VTT has a GM/player permission split (Foundry ownership levels, Roll20 GM layer). | MEDIUM | Model it as **seats**: a table has one GM seat and N player seats, and a seat has an occupant (`human` now, `ai` in v2). Permissions attach to the seat, not to the user. This is the single most important v2-readiness decision. |
| Presence (who is online now) | Live play needs "is everyone here?"; async needs "who has been around". | LOW | Online dot + "last seen" per seat. Cheap once there is a realtime channel. |
| Character portrait/avatar per seat | Makes the feed readable and feels like a game, not a spreadsheet. Every VTT has it. | LOW | Image upload (or preset art) per character. Storage choice belongs to STACK research. |

#### B. Session feed (narration + actions)

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Narration feed: GM narration posts, player action posts, roll cards, system events, in chronological order | This is the "table". PbP lives in a feed (forum/Discord), and every VTT has a chat log. | MEDIUM | Make it a **typed event log**: `narration`, `action` (in character), `ooc`, `roll`, `roll_reveal`, `clue_reveal`, `scene_change`, `session_start/end`, `whisper`. Typed events (not raw chat text) are what make the journal, the "since you left" digest and the v2 AI GM possible. |
| In-character vs out-of-character (OOC) separation | Beginners ask lots of rules questions ("can I do this?"). Mixing them into the story ruins the log. The vault already has `(OOC ...)`. PbP communities use a separate OOC thread almost universally. | LOW | A toggle on the composer or a separate "mesa" side panel. Render OOC visually quieter. Exclude it from the journal by default. |
| Private GM-to-player messages (whisper) | Roll20 `/w`, Foundry whispers, and Discord DMs in PbP all exist because GMs constantly give one player info the others lack (a vision, a secret clue, split party). | LOW-MEDIUM | Same event type with a recipient list. Server filters by seat. Can also carry a clue reveal. |
| Current scene card (where, when, who is present, visible dangers) | Theater-of-the-mind play needs an anchor. Alchemy builds its whole pitch on "scenes". The vault's `painel-da-cena` mod and "cena atual" are this. Beginners lose track without it. | MEDIUM | A structured record, not free text only: `title`, `location`, `time`, `present characters`, `public description`, `image`, plus a GM-only `notes/dangers` part. The **v2 AI GM depends on this being structured**. |
| Edit/delete own text posts (with "edited" mark); rolls are immutable | Typos are normal. Rolls must never be editable. | LOW | Rolls, roll reveals and clue reveals are append-only. A correction is a new event. |

#### C. Dice

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Server-side dice, result visible to all, no reroll/delete | Core Value. The vault's `dados` mod enforces it by hook; here the architecture enforces it. Avrae and Discord bots get trust because the bot, not the player, rolls. | MEDIUM | Server generates with a CSPRNG, stores the roll (expression, individual dice, total, who, when, visibility) and broadcasts it. The client never produces a number; a dice animation only *plays back* the server result. |
| Click-to-roll from the sheet (attribute, skill, attack) | Roll20 sheet roll buttons, Foundry sheet rolls, Demiplane, Avrae auto-generated macros. For beginners this is how they roll at all. | MEDIUM | The template declares roll actions referencing sheet fields; the client sends "roll action X for character Y" and the **server** resolves the formula from the stored sheet (the client cannot send a fake modifier). |
| Free dice notation (`2d20kh1+5`, `3d6`) | Experienced players and the GM expect it. Every roller supports it (Avrae supports keep highest/lowest, reroll, exploding). | MEDIUM | Needed operators for the systems in play: `NdX`, `+/-` constants, `kh/kl` (keep highest/lowest), multiple terms. Exploding/reroll can wait. **Ordem Paranormal** (the vault's system) rolls *attribute-many d20s keep highest* and 2d20 keep lowest at attribute 0, so the dice count itself comes from a field, and there is a special case at zero. The formula language must handle that from day one. |
| Roll card that reads in plain language | Beginners do not know what "17" means. Demiplane's selling point is "click any element to see the rule". | MEDIUM | Show the dice, which were kept, modifiers by name ("Luta +5"), the total and, when a difficulty is known, the outcome in words ("Sucesso: precisava de 15"). Depends on the template defining a difficulty scale. |
| GM hidden roll, revealable later | Owlbear 2.0 has a hidden-roll toggle; Foundry has GM-only and blind modes; Roll20 needs an API script for it (and players ask for it in its forums). | MEDIUM | Three visibility modes are enough: **public**, **GM-only** (GM rolls in secret), **blind** (a player clicks, only the GM sees the number; for perception/insight checks). Players see a placeholder card ("O mestre rolou algo") in GM-only/blind mode, which Foundry users accept. **Reveal** is a new event pointing at the original roll, never a mutation, so the audit trail stays intact. |

#### D. Character sheets and templates

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Per-system sheet templates (data-defined, not hardcoded) | Foundry systems define a data model per actor type; Roll20 ships per-system sheets; Alchemy, Let's Role and Quest Portal have sheet builders. The project explicitly wants any system. | HIGH | A template is a JSON document: fields + layout + roll actions + glossary + difficulty scale. Sheets store values keyed by field id. This is the backbone; almost everything else touches it. |
| No-code template editor (minimum viable) | Required by PROJECT.md. The GM (the author or the one friend who has GMed) must create a system without code. Foundry's Custom System Builder and Let's Role show it is doable; Roll20 never shipped an official one and community sheet-building there is HTML/CSS/JS. | HIGH | See "Sheet template editor: minimum spec" below. Build **form-based, not drag-and-drop canvas**: a list of sections, each a list of fields, reorder with up/down or simple drag in a list. A free-layout canvas is an anti-feature at this scale. |
| Bundled starter templates (at least the system the group will actually play + one generic) | Beginners and even the GM will not build a template before their first game. Every successful tool ships ready-made sheets (Roll20 sheet index, Foundry systems, Alchemy's licensed systems). | MEDIUM | Ship templates as data files (same JSON the editor produces). This also dogfoods the editor: if the editor cannot express the starter template, the editor is not done. |
| Template import/export (JSON file) | Foundry CSB and Alchemy option lists import/export as JSON; it is how templates are shared between tables. | LOW | Comes almost free once templates are JSON. Lets the author share a template with another GM friend. |
| Character sheet created from a template, with player-owned fields | Players own their sheet; the GM can edit any sheet (Foundry "Owner" permission). | MEDIUM | Per-field edit permission in the template: `player`, `gm`, or `derived` (computed, nobody edits). |
| Resource bars (HP, Sanity, Effort...) editable in one tap | The most-changed numbers in play. Alchemy has "Pip" and "Trackers"; the vault's painel-da-cena shows bars. | LOW-MEDIUM | Current/max + color. Quick +/- in the sheet and in a compact party panel. Changes emit an event to the feed ("Ana perdeu 4 PV"), visible to GM at minimum. |
| Guided character creation for beginners | PROJECT.md requirement. Roll20 Charactermancer, Demiplane Nexus builders and D&D Beyond all exist because blank sheets scare new players. Alchemy's "Learn to Play" sessions offer pre-made characters for the same reason. | MEDIUM-HIGH | Derive the wizard **from the template**: each section can be marked as a creation step with a short explanation; numeric groups can have a point budget ("distribua 4 pontos"); selects show option descriptions. Also support "**GM gives the player a pre-made character**" (copy a sheet to a seat), which is the cheapest beginner path of all. |
| In-context term explanations (hover/tap on "DT", "Sanidade") | PROJECT.md requirement. Demiplane's tooltips and "Click-To-Know" are its main beginner feature. | LOW-MEDIUM | A **glossary inside the template** (term -> short definition -> optional longer rules text), plus per-field help text. Render as tooltip on hover **and on tap/focus** (mobile later, keyboard now). Also auto-link glossary terms in roll cards and narration where cheap. Demiplane had to make tooltips "less eager": use a small delay and a dotted underline, never auto-popups. |

#### E. GM secrets

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| GM-only content enforced by the server (notes, NPC "GM side", scene dangers, hidden rolls, unrevealed clues) | Foundry ownership levels, Roll20 GM layer, the vault's `guarda-dos-segredos` mod. Beginners will click everything; secrets must not reach their client at all. | MEDIUM | Visibility is a property of every record (`public`, `gm`, list of seats). Filter on the **server** before sending. Never send secrets and hide them with CSS. This is also exactly the boundary the v2 AI GM reads from. |
| Reveal to one player or to all (handout-style) | Foundry "show to players" + modules for per-player selection (Selective Show, Monk's Enhanced Journal) show demand for per-player reveal. | LOW-MEDIUM | Reveal = event that changes the record's visibility and drops a card in the feed (or in a whisper). |

#### F. Journal and clues

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Session journal: GM's official summary + each player's complementary summary | PROJECT.md requirement; central in the vault. Campaign journals are a staple of PbP and VTT play (Foundry journals). | LOW-MEDIUM | One entry per session: GM section + one section per player seat (each author edits only their own section, so no real-time co-editing is needed). Link the session to its feed range so "read what happened" is one click. Prompt for summaries at "end session". |
| Personal clue notebook (private per player) + shared group clue board | PROJECT.md requirement. Investigation games (Ordem Paranormal, Call of Cthulhu) live on this. | MEDIUM | Clues are records with `text`, `source` (session/scene/NPC), `owner`, `visibility`. A player can **promote** a personal clue to the shared board. The GM can **hand** a clue to one player (goes to their personal notebook) or to the board. Keep the board a list/cards with tags; a node-and-string "conspiracy board" is a later differentiator. |
| "Open threads" list (linhas abertas) | The vault uses it; it keeps async campaigns from losing plot. | LOW | Simple list on the campaign, GM-edited, public or GM-only per item. Doubles as AI context in v2. |

#### G. Async play

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Unread marker + "since you were away" view | In PbP, catching up is the main friction; Discord's unread line is why most PbP runs there (StartPlaying, Paizo forum). | MEDIUM | Store a per-seat `last_seen_event_id`. Show a divider in the feed and a compact digest card: N narrations, rolls involving you, clues you received, sheet changes to your character, whose move it is. **No AI needed in v1**: it is a query over typed events. |
| "Whose move is it" / waiting-on indicator | PbP GMs post status updates and ping the player on turn change (Medium PF2e PbP guide); mobile async games notify on "your turn". | MEDIUM | Avoid strict turn order outside combat (see anti-features). The GM sets **who the scene is waiting on** (one, several, or "anyone"). Show it at the top of the feed and on the table list. |
| Notifications when something is new for you | Without them, async dies; players check "once a day" at best (Meeple Mountain PbP advice). | MEDIUM-HIGH | Three layers: (1) in-app badges; (2) OS notification while the app is running in the tray (Tauri); (3) **out-of-app** channel when the app is closed. Layer 3 is the hard one: a desktop app that is closed cannot receive anything. The cheapest out-of-app option for a friends group is a per-table **Discord webhook** (no provider account, they already use Discord); email needs a sending service. Decide in requirements. |
| Pace setting + gentle nudge | Storium sets a target pace (moves per player per week) and sends a polite nudge to inactive players. | LOW-MEDIUM | Per table: "esperamos resposta em até X dias". After X, the waiting-on player gets a reminder and the GM sees "parado há 3 dias". |
| Live and async on the same campaign | PROJECT.md: v1 is done only when both work in the same campaign. | MEDIUM | Same feed, same events. A "live session" is just a session the GM opens with everyone online; async play happens in the same feed between or inside sessions. Do not build two modes with two data models. |

#### H. Look and feel

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Cozy, game-like visuals without hiding controls | PROJECT.md requirement. Alchemy wins narrative players on atmosphere (backgrounds, music, overlays); Owlbear's blog ("Designing for Fun") argues for simple, playful UI. | MEDIUM | Theme per template/campaign (colors, fonts, background image), dice animation that plays back server results, portrait-first feed. Rule: every action has a visible button with a label; atmosphere goes into backgrounds, typography and motion, never into hiding controls behind icons only. |

---

### Differentiators (Competitive Advantage)

These align with the Core Value ("beginners play a whole campaign without knowing dice notation or rules by heart"). Pick a few, not all.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **GM roll request** ("Teste de Percepção, DT oculta"): GM posts a request card; the target player sees a big button; the server resolves against a hidden or visible difficulty | Removes the main beginner question ("what do I roll?"). Roll20/Foundry players usually type or find it themselves. It also maps exactly to how the vault GM works ("oferece as opções e espera o rola"). | MEDIUM | Request = event with `skill/action ref`, `difficulty` (visible or GM-only), target seat(s). Player response = roll event linked to the request. **This is also the exact API the v2 AI GM will call.** Highest-value differentiator. |
| **"Before you roll" options** | The vault's `_modelo.md` has a section "Antes do dado: o que quem joga decide" (spend resources, powers, help). Showing those as checkboxes on the roll prompt teaches the system while playing. | MEDIUM | Template defines spendable options (cost, effect as a modifier, limit). Needs the formula engine to accept optional modifiers. Can start as a plain text hint and grow. |
| **Plain-language outcomes with degrees of success** | "Sucesso com custo", "Crítico" in words, colored, with the difficulty step name ("Difícil, 20"). Beginners learn the scale by seeing it. | MEDIUM | Template defines difficulty scale (named steps + numbers) and result bands. Depends on roll requests carrying a difficulty. |
| **"Since you were away" digest card** | Most PbP happens in Discord, where catching up means scrolling. A typed digest is something Discord cannot do. | MEDIUM | Listed as table stakes for the unread marker; the *digest card* is the differentiator. v2: AI writes a 3-line recap from the same events. |
| **Template = system guide** (glossary + difficulty scale + roll conventions + short rules pages, mirroring `_modelo.md`) | One artifact serves the sheet, the tooltips, the roll cards and (in v2) the AI GM's rules context. No competitor connects these. | MEDIUM-HIGH | Keep rules prose as optional Markdown pages attached to the template, with fixed headings matching `_modelo.md` ("Notação dos dados", "Teste e escala de dificuldade", "Antes do dado", "Ficha", "Combate", "Descanso"...). The structured parts (fields, rolls, glossary, scale) are what the app executes; the prose is reference and AI context. |
| **Pre-made characters and "learn to play" one-shot template** | Alchemy runs "Learn to Play" sessions with ready characters because it works for beginners. | LOW (once sheets exist) | GM can create sheets and hand them to seats. Ship one sample adventure/one-shot later. |
| **Safety tools: lines & veils at session zero + anonymous X-card button** | Roll20 added X-card/Script Change/Palette to all new games; StartPlaying recommends anonymous lines & veils; no VTT has a native anonymous lines & veils form. For a group of beginner friends, a session-zero form is cheap and caring. | LOW | Session-zero form (anonymous submissions aggregated for the GM) + an X-card button in the composer that posts an anonymous "pause/skip" signal. |
| **Party panel with bars** | The vault's painel-da-cena. One glance at everyone's HP/Sanity. | LOW-MEDIUM | Template marks which fields are "in-play" fields; the panel shows those for every character in the scene. |
| **Clue links** (clue -> NPC / location / session) and a simple visual board | Investigation fun; matches the vault's investigation notes. | MEDIUM | Start with tags/links in a list. The visual "corkboard with strings" is a v1.x/v2 differentiator, not v1. |
| **Session-end checklist** | The vault's `/fim` checks "campos que mudam em jogo". The app can list changed sheet fields and prompt summaries. | LOW-MEDIUM | Template flags "check at session end" fields. End-session flow: summary prompt for GM + players, list of changed fields, open threads review. |

---

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Battle maps, grid, tokens, fog of war, dynamic lighting | "A VTT has maps." Roll20/Foundry/Owlbear are built around them. | This is the bulk of a classic VTT's complexity (canvas rendering, sync of token positions, vision). The group plays theater of the mind (the vault never had maps). Alchemy shows a narrative-only VTT is a viable niche. | Scene image + "show image/handout to players". At most, later: a static image with simple pins. |
| Scripting/macro language in templates (JavaScript sheet workers, Foundry-style code, API sandbox) | Power users want automation. | Security risk (running others' code), huge support surface, impossible for the beginner GM, and the editor becomes a programming IDE. Roll20 sheet authoring needs HTML/CSS/JS and its community still asks for a no-code builder. | A small **declarative formula language**: field references, arithmetic, `min/max`, keep highest/lowest, one conditional. Enough for derived values and roll formulas. |
| Full rules automation (auto-apply damage, condition engines, action economy, spell slots logic per system) | Foundry D&D5e-style automation is impressive. | Per-system code, contradicts "any system via template", and breaks when the GM improvises (which the vault's GM philosophy relies on). | Manual bar edits with one-tap +/- and feed events. The GM (human or AI) adjudicates. |
| Strict initiative/turn order everywhere | Feels "correct" and orderly. | In async it blocks ready players waiting for one slow player; the Conclave team removed turn order for exactly this. | "Waiting on" set by the GM; a simple optional initiative list only for combat scenes. |
| Client-side dice or physics dice that decide the result | 3D dice are fun (Owlbear, dddice). | Forgeable; breaks the Core Value. | Server decides; client animation plays back the known result. |
| Deleting or re-rolling a roll | "I misclicked." | Re-opens the cheating door the vault's `dados` mod closed. | Rolls are immutable; GM can mark a roll "anulada" (void, with reason) as a new event. Still visible. |
| Built-in voice/video chat | Live sessions need voice. | WebRTC is a project of its own; friends already use Discord. | Live sessions run with Discord voice + this app. Maybe a "link to voice channel" field on the table. |
| Public game discovery, LFG, public profiles, ratings | Roll20/StartPlaying have them. | Friends-only scope; adds moderation, abuse, privacy concerns. | Invite-only tables. |
| Content marketplace / compendium / importing rulebook PDFs | Demiplane/Roll20 sell licensed content. | Licensing and legal problems; huge data work. | GM writes the template and short summaries (as the vault does). Rulebooks stay outside the app. |
| Heavy account system (email verification, passwords, OAuth with several providers) | "Proper" auth. | Friction kills invites for non-gamer friends; more to secure and maintain. | Invite code + display name + device token, with recovery code or optional magic link for a second device. |
| Real-time collaborative rich-text editing (Google Docs-style CRDT) for journal and notes | Shared editing sounds natural. | CRDT/OT sync is HIGH complexity for little gain in a 2-6 person group. | Per-author sections; shared board items are discrete cards (last write wins per card). |
| Free-form drag-and-drop sheet canvas (pixel layout) | Feels like "a real sheet builder" (Sheet Architect, Let's Role layouts). | Pixel layouts break on resize and on mobile (which is planned); the editor becomes a design tool. | Sections + fields in an ordered list, responsive grid with 1-3 columns per section. |
| AI features in v1 (AI summaries, AI glossary, AI template generation) | Tempting since the vault already uses AI. | Out of scope by PROJECT.md; costs tokens and needs key management. | v1 builds the *data* the AI will need (typed events, structured scene, secrets, summaries). v2 adds the AI on top. |
| Per-user gamification (XP badges, streaks, achievements for players) | "Game-like look." | Noise; can pressure friends in async play. | Game-like means atmosphere and dice feel, not meta-rewards. |
| Dice notation as the primary way to roll | Familiar to veterans. | Exactly what the Core Value says beginners should not need. | Notation exists in an "advanced" input; buttons are the default path. |

---

## Sheet template editor: minimum spec

What the no-code editor must express so it can cover the vault's `Sistemas/_modelo.md` sections that the app *executes*. Everything else in `_modelo.md` is prose (Markdown reference pages).

**Template-level settings**
- Name, edition, short premise text (maps to the `_modelo.md` frontmatter and premise).
- Dice conventions: default roll formula pattern for tests (maps to "Notação dos dados").
- Difficulty scale: ordered list of named steps with a number and one-line meaning (maps to "Teste e escala de dificuldade").
- Result bands / degrees of success, if the system has them (critical, success, success with cost, failure).
- Glossary: term, short definition (tooltip), optional longer text (maps to the abbreviations bullet in "Notação dos dados").
- Theme (colors, background, fonts from a small preset list).
- Optional Markdown reference pages with the `_modelo.md` headings.

**Field types (minimum)**

| Type | Example | Notes |
|------|---------|-------|
| Short text | Nome, Origem | |
| Long text (Markdown) | Aparência, Histórico, Anotações | |
| Number | Agilidade, NEX | min/max optional |
| Resource bar (current/max) | PV, Sanidade, PE | color; quick +/-; flagged "in play" |
| Checkbox / toggle | Morrendo, Enlouquecendo | |
| Select (one of options) | Classe, Trilha | each option has a description shown in creation |
| Tags (many of options) | Condições | |
| Repeating group (list of rows with sub-fields) | Perícias (nome, atributo, bônus), Inventário (item, espaço, qtd), Ataques | the hardest type; needed by almost every system |
| Derived value (formula) | Defesa = 10 + Agilidade + bônus | read-only, recomputed by the server |
| Roll action | "Luta" -> `{Força}d20kh1 + {Luta.bonus}` | button in the sheet; may live inside a repeating row |
| Image | Retrato | |

**Per-field properties (minimum)**
- Label (pt-BR), stable id (never changes once sheets exist).
- Help text / glossary term link (tooltip).
- Who edits: player / GM / derived.
- Flags: `in_play` (shows in party panel), `check_at_session_end`, `creation_step` + optional point budget for its group.

**Formula language (minimum)**
- Field references (including the current repeating row), integer arithmetic, `min`, `max`, `floor`.
- Dice terms where the count can be a field (`{Força}d20`), keep highest/lowest, and one conditional (`se {Força} = 0 então 2d20kl1 senão {Força}d20kh1`). Ordem Paranormal needs exactly this.
- Evaluated on the **server** for rolls and derived values; the client may preview with the same parser (shared grammar, or a Rust implementation compiled for both sides; STACK/ARCHITECTURE decide).

**Template lifecycle**
- Versioning: editing a template used by existing sheets must not silently break them (renamed id = lost data). Minimum: field ids immutable, adding fields is safe, removing fields asks for confirmation and keeps old values hidden. Flag for PITFALLS.

---

## Feature Dependencies

```
Identity (device token + recovery)
    └──requires──> Table + invite code
                       └──requires──> Seats/roles (GM seat, player seats; occupant human|ai)
                                          ├──> Server-side visibility filter (secrets)
                                          │       ├──> Hidden/blind rolls + reveal
                                          │       ├──> Whispers
                                          │       ├──> GM-only scene notes, NPC "GM side"
                                          │       └──> Clues (personal / shared / GM-unrevealed)
                                          └──> Typed event log (feed)
                                                  ├──> Unread cursor -> "since you were away" digest
                                                  ├──> Waiting-on indicator -> notifications -> pace nudges
                                                  ├──> Session boundaries -> Session journal (GM + per-player)
                                                  └──> Roll events

Dice engine (parser + CSPRNG, server)
    ├──> Free notation rolls
    └──> Formula language (field refs, kh/kl, conditional)
             └──requires──> Template data model (fields, ids)
                                ├──> Template editor (no-code)
                                │       └──> Starter templates (authored with the editor's JSON)
                                ├──> Character sheet from template
                                │       ├──> Click-to-roll (server resolves from stored sheet)
                                │       ├──> Resource bars -> Party panel
                                │       └──> Guided creation wizard (creation steps, budgets)
                                ├──> Glossary -> tooltips (sheet, roll cards, narration)
                                └──> Difficulty scale -> plain-language outcomes
                                                             └──> GM roll requests (differentiator)
                                                                     └──> v2: AI GM calls the same request API

Scene record (structured) ──enhances──> Feed, party panel, digest, v2 AI context
Session journal summaries ──enhances──> v2 AI context compression
Strict turn order ──conflicts──> Async pacing (use waiting-on instead)
Client-side dice ──conflicts──> Server-authoritative dice
Real-time co-editing ──conflicts──> "simple, sustainable" constraint (use per-author sections)
```

### Dependency Notes

- **Everything secret requires seats + server-side visibility filtering.** Build it in the first data-model phase, not as a later "permissions pass". Retrofitting visibility onto a feed that already broadcasts everything is a rewrite.
- **Click-to-roll requires the template data model and the formula language**, and the formula language requires the dice engine. Order: dice engine -> template model -> sheet -> click-to-roll. The editor UI can come after the model (starter templates can be hand-written JSON first).
- **Plain-language outcomes and GM roll requests require the template's difficulty scale.** Put the scale in the template model from the start even if the editor UI for it comes later.
- **The digest, notifications and journal all require typed events.** A plain chat table would force a migration later.
- **Guided creation requires the template to carry creation metadata** (steps, budgets, option descriptions). Add those fields to the model early; the wizard UI can come after the plain sheet.
- **Notifications outside the app conflict with "desktop app only, no server push"** unless an external channel (Discord webhook or email) is chosen. This is a requirements decision.

---

## What the v2 AI GM will depend on (do not paint v1 into a corner)

| v1 feature | What the AI GM needs from it | v1 design rule |
|------------|------------------------------|----------------|
| Seats/roles | AI occupies the GM seat with the same permissions as a human GM | Permissions on seats, occupant type `human \| ai`; no "GM = table creator user" shortcut |
| Typed event log | Reads history as structured events; writes narration events | Typed events with author seat; IC/OOC distinction (the AI must not narrate over OOC chatter) |
| Server-side dice + roll requests | The AI must **never invent a number** (the vault's `dados` rule). It requests rolls through the API and reads results | Roll requests are a server API, not just a UI flow. GM-only and blind visibility available to any GM seat |
| GM-only records (scene notes, NPC GM side, unrevealed clues, open threads) | Its private memory/secret layer, the `Segredos/` folder of the vault | Store secrets as structured records with visibility, not as GM-only chat messages |
| Structured scene state | The "always in context" layer (AI Dungeon calls this Plot Essentials) | Scene as a record with fields, not only a narration post |
| Session journal (GM summary + player summaries) | Context compression: vault sessions exceed 100k tokens; summaries replace raw history (AI Dungeon: auto-summary + memory bank) | One summary per session, linked to its event range; make summaries a first-class field |
| Template glossary, difficulty scale, rules pages | Rules context for adjudication (the vault's `Sistemas/<sistema>.md`) | Keep `_modelo.md`-aligned headings so the AI can fetch only the section it needs |
| NPC records | Triggered context per entity (AI Dungeon "Story Cards" are injected only when mentioned) | NPCs/locations as records with a public part and a GM part, with names/aliases (usable as triggers later) |
| Waiting-on + pacing | The AI GM must know when to act in async (all awaited players have posted) | "Waiting on" is state on the scene, not just text |

---

## MVP Definition

### Launch With (v1)

- [ ] Table + invite code + durable lightweight identity: the group cannot gather without it
- [ ] Seats/roles with server-enforced visibility: secrets, hidden rolls and v2 all sit on it
- [ ] Typed event feed with narration, IC actions, OOC, whispers: it is the table
- [ ] Structured current-scene card (public + GM part): narrative anchor, v2 context
- [ ] Server dice engine with notation incl. kh/kl and field-driven dice count: Core Value; Ordem Paranormal needs it
- [ ] Roll visibility public / GM-only / blind + reveal: PROJECT.md requirement
- [ ] Template data model (fields, repeating groups, derived values, roll actions, glossary, difficulty scale, creation metadata)
- [ ] One hand-tuned starter template for the system the group will play + one generic template
- [ ] No-code template editor (form-based list of sections/fields): PROJECT.md requirement
- [ ] Character sheet from template, resource bars with quick +/-, click-to-roll resolved server-side
- [ ] Glossary tooltips (hover + tap/focus) on sheet and roll cards
- [ ] Guided creation wizard derived from template + "GM hands a pre-made sheet to a seat"
- [ ] Plain-language roll card (dice, kept dice, named modifiers, total, outcome vs difficulty when known)
- [ ] GM roll requests (highest-value differentiator, and the v2 AI API)
- [ ] Sessions: start/end, journal with GM summary + per-player sections, end-session prompt
- [ ] Clues: personal notebook, shared board, GM hand-out, promote personal -> shared; open threads list
- [ ] Async: unread cursor + "since you were away" digest, waiting-on indicator, in-app + tray OS notifications, one out-of-app channel (decide: Discord webhook vs email)
- [ ] Theme per template/campaign + dice animation playing back server results

### Add After Validation (v1.x)

- [ ] "Before you roll" spendable options: add when the group plays a system where pre-roll spending matters every scene
- [ ] Pace setting + automatic nudges: add when async scenes start stalling
- [ ] Party panel of in-play bars: add when groups reach 4+ players
- [ ] Session-zero form with anonymous lines & veils + X-card button: add before the first campaign with players outside the core group (cheap; could move into v1)
- [ ] Session-end checklist of changed fields: add when sheets drift between sessions
- [ ] Visual clue board (cards + links): add when an investigation campaign accumulates 20+ clues
- [ ] Template versioning UI (migrate sheets when fields are removed/renamed): add when the first template edit breaks a sheet
- [ ] Simple combat initiative list (optional per scene)

### Future Consideration (v2+)

- [ ] AI GM occupying the GM seat (uses roll requests, scene state, secrets, summaries)
- [ ] AI-written "since you were away" recap and AI draft of session summary
- [ ] AI-assisted template creation from a rulebook summary (MCP), per PROJECT.md
- [ ] Mobile client (frontend already SPA)
- [ ] Import of an Obsidian vault campaign (Tauri reads local folders)
- [ ] Scene images with pins (the most a "map" should ever become here)

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Table + invite + identity | HIGH | MEDIUM | P1 |
| Seats/roles + server visibility | HIGH | MEDIUM | P1 |
| Typed event feed (IC/OOC/whisper) | HIGH | MEDIUM | P1 |
| Server dice engine + notation | HIGH | MEDIUM | P1 |
| Hidden/blind rolls + reveal | HIGH | MEDIUM | P1 |
| Template data model | HIGH | HIGH | P1 |
| Starter templates | HIGH | MEDIUM | P1 |
| Sheet from template + bars + click-to-roll | HIGH | MEDIUM | P1 |
| No-code template editor | MEDIUM (GM only) | HIGH | P1 (required by PROJECT.md; can ship after sheets work from hand-written JSON) |
| Glossary tooltips | HIGH | LOW | P1 |
| Guided creation wizard | HIGH | MEDIUM | P1 |
| Plain-language roll card | HIGH | MEDIUM | P1 |
| GM roll requests | HIGH | MEDIUM | P1 |
| Structured scene card | HIGH | MEDIUM | P1 |
| Session journal | HIGH | LOW | P1 |
| Clue notebooks + board + open threads | MEDIUM-HIGH | MEDIUM | P1 |
| Unread + digest | HIGH | MEDIUM | P1 |
| Waiting-on + notifications | HIGH | MEDIUM-HIGH | P1 |
| Theme + dice animation | MEDIUM | MEDIUM | P1 (light version) |
| Pace + nudges | MEDIUM | LOW | P2 |
| "Before you roll" options | MEDIUM | MEDIUM | P2 |
| Safety tools | MEDIUM | LOW | P2 |
| Party panel | MEDIUM | LOW | P2 |
| Session-end checklist | MEDIUM | LOW | P2 |
| Visual clue board | MEDIUM | MEDIUM | P3 |
| Combat initiative list | LOW-MEDIUM | LOW | P3 |
| Maps/tokens/fog | LOW (for this group) | HIGH | Never (anti-feature) |

**Priority key:**
- P1: Must have for launch
- P2: Should have, add when possible
- P3: Nice to have, future consideration

---

## Competitor Feature Analysis

| Feature | Roll20 / Foundry VTT | Owlbear Rodeo / Alchemy RPG | Discord bots (Avrae) / PbP forums / Storium | AI GM apps (Friends & Fables, AI Dungeon) | Our Approach |
|---------|----------------------|-----------------------------|----------------------------------------------|-------------------------------------------|--------------|
| Core surface | Map + tokens + chat log | Owlbear: lightweight map + extensions. Alchemy: cinematic scenes, theater of the mind | Text channel/thread | Chat with AI narrator | Narration feed + scene card, no map |
| Dice trust | Server rolls in chat; Foundry roll modes | Owlbear 2.0 built-in roller with hidden toggle; 3D dice extensions | Bot rolls (trusted because the bot rolls); forums use external rollers | AI app rolls internally | Server CSPRNG, immutable, animation only replays |
| Hidden rolls | Foundry: GM roll, blind roll (placeholder card), self roll; Roll20: no native player-blind roll, needs API script | Owlbear: hidden roll toggle | Rare | n/a | Public / GM-only / blind + reveal event |
| Sheets | Foundry: per-system code data models (TypeDataModel); no-code via Custom System Builder module with JSON template import. Roll20: HTML/CSS/JS sheets, Charactermancer for few systems | Alchemy: sheet builder with blocks (value, pip tracker, tags, dropdown, Markdown) and published sheets | Avrae imports D&D Beyond/Dicecloud/Google Sheets and auto-creates roll macros | F&F tracks HP, inventory, spell slots (D&D 5e only) | JSON templates + form-based no-code editor + starter templates |
| Beginner help | Charactermancer (limited systems) | Alchemy "Learn to Play" sessions with ready characters | Storium: cards frame what you can do | AI explains on request | Glossary tooltips, guided creation, GM roll requests, plain-language outcomes (Demiplane-style "click to know") |
| Secrets | Foundry per-document ownership + "show to players"; modules add per-player show | GM-only layers/fog | DMs | n/a (AI holds secrets) | Server-filtered visibility on every record; reveal to one or all |
| Journal | Foundry journals (rich, permissioned) | Alchemy notes | Thread history | AI Dungeon: auto-summary + memory bank | Session journal: GM summary + per-player sections, linked to feed range |
| Async | Not designed for it (Roll20 forum asks for "notify GM when board changes") | Not designed for it | Native (Discord pings, unread line). Storium: target pace + automatic nudges, locks moves once others post | Async by nature (always-on AI) | Unread cursor, digest, waiting-on, notifications, pace nudges |
| Safety tools | Roll20: X-card, Script Change, Palette in all new games | — | Usually a shared doc | — | Session-zero form + anonymous X-card (P2) |
| AI memory model | — | — | — | AI Dungeon: always-on Plot Essentials + triggered Story Cards + summaries | v1 stores scene (always-on), NPC/clue records (triggerable), session summaries (compression) |

---

## Sources

- Foundry VTT, System Data Models: https://foundryvtt.com/article/system-data-models (HIGH, official)
- Foundry VTT, TypeDataModel API v14: https://foundryvtt.com/api/classes/foundry.abstract.TypeDataModel.html (HIGH, official)
- Foundry Custom System Builder package: https://foundryvtt.com/packages/custom-system-builder (MEDIUM)
- Foundry journal permissions and "show to players": https://foundryvtt.wiki/en/basics/Journal , https://foundryvtt.com/packages/selectiveshow , https://foundryvtt.com/packages/monks-enhanced-journal (MEDIUM)
- Foundry chat roll modes (`/gmr`, `/br`): https://github.com/foundry-vtt-community/wiki/blob/main/Chat.md (MEDIUM)
- Roll20 Building Character Sheets: https://wiki.roll20.net/BCS ; Charactermancer: https://wiki.roll20.net/Charmancer (MEDIUM, wiki partly dated)
- Roll20 forum threads on GM-blind rolls (e.g. https://app.roll20.net/forum/permalink/9882522) (LOW-MEDIUM, community, older)
- Roll20 safety tools / lines and veils: https://blog.roll20.net/posts/guest-blog-an-introduction-to-lines-and-veils , https://en.wikipedia.org/wiki/X-Card (MEDIUM)
- Owlbear Rodeo 2.0 Dice Deep Dive: https://blog.owlbear.rodeo/owlbear-rodeo-2-0-dice-deep-dive/ ; extensions: https://extensions.owlbear.rodeo (MEDIUM-HIGH, official blog)
- Owlbear "Designing for Fun": https://blog.owlbear.rodeo/designing-for-fun/ (MEDIUM)
- Alchemy RPG: https://alchemyrpg.com ; Sheet Builder help: https://help.alchemyrpg.com/en/articles/11050124-sheet-builder ; StartPlaying new player's guide: https://startplaying.games/blog/virtual-table-tops/the-new-players-guide-to-alchemy-rpg (MEDIUM, vendor)
- Demiplane tooltips / Click-To-Know: https://paizo.com/community/blog/v5748dyo6sibf , https://demiplane.com/changelog (MEDIUM, vendor)
- Let's Role system builder: https://lets-role.com/help/en/system-builder/my-first-system (MEDIUM, vendor)
- Avrae docs: https://avrae.readthedocs.io/en/latest/cheatsheets/get_started.html (MEDIUM-HIGH, official docs)
- Storium player guide (pace, nudges, move locking): https://storium.com/help/basics , https://storium.com/help/making-moves , https://storium.com/help/managing-play (MEDIUM, official help)
- PbP practice: https://medium.com/john-f-marion-tabletop/how-to-run-a-pathfinder-2e-play-by-post-game-over-discord-d8ae64beb70e , https://gamedeveloper.com/design/adding-asynchronicity , https://intercom.help/startplaying/en/articles/14425612-what-is-play-by-post , https://www.meeplemountain.com/?p=20368 (LOW-MEDIUM, community)
- Friends & Fables: https://www.fables.gg/ , https://fables.gg/blog/a-new-chapter , https://top.gg/bot/1087069826482184204 (LOW-MEDIUM, vendor/listing; multiplayer status unclear)
- AI Dungeon context layers: https://help.aidungeon.com/faq/story-cards , https://help.aidungeon.com/faq/plot-essentials , https://help.aidungeon.com/faq/what-goes-into-the-context-sent-to-the-ai (MEDIUM-HIGH, official help)
- Project grounding: `.planning/PROJECT.md`; RPG-base `README.md` and `Sistemas/_modelo.md` (author's vault, read-only)

---
*Feature research for: narrative VTT + play-by-post for beginner friends (RPGProject)*
*Researched: 2026-12-15*
