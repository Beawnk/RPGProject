# Phase 1: Mesa ao vivo - Research

**Researched:** 2026-12-15
**Domain:** Walking skeleton of a realtime app: React + Redux Toolkit + TypeScript + Tailwind SPA (Tauri 2 desktop + same SPA on the web), Cloudflare Worker + Durable Objects (SQLite, WebSocket Hibernation), shared pure `packages/core`, Windows NSIS build in CI.
**Confidence:** MEDIUM-HIGH. Versions and peer ranges were read from the npm registry and crates.io today; APIs were checked against docs pages and published `.d.ts` files of the exact versions where it mattered. The GSD `classify-confidence` seam rates every `webfetch`/`websearch` finding LOW, so, as in `.planning/research/PITFALLS.md`, each claim also carries a source tag: `[registry]` (npm/crates.io metadata read today), `[official]` (vendor docs page fetched today), `[published-types]` (the `.d.ts`/source of the exact published version, fetched from unpkg today), `[ASSUMED]` (training knowledge, needs a check during execution).

## Summary

Phase 1 is a walking skeleton with real product value: create a table, invite by code, join with only a display name, and exchange narration (GM) and action/speech (player) live, with presence, from the installed Tauri build and from the browser, against the deployed server. Everything rests on four foundations that later phases reuse unchanged: (1) the npm-workspaces monorepo with a pure TypeScript `packages/core` imported as source by both client and Worker, (2) one Durable Object per table holding an append-only, server-sequenced event log with idempotent commands (`clientCmdId`), (3) device identity (opaque random token, stored in Windows Credential Manager through the Rust `keyring` crate in the app and in `localStorage` on the web, behind a `tauri | browser` platform adapter), and (4) a deploy path (one Worker serving both the API and the web SPA as static assets) plus a CI job that builds the NSIS installer.

Three findings change what the project docs say. **First, `@cloudflare/vitest-pool-workers` is deprecated**: npm marks it "renamed to `@cloudflare/vitest-plugin`. This package will not receive future updates." The new plugin (`1.11.3`) peers on `vitest ^4.1.0 || ^5.0.0`, so the CLAUDE.md rule "pin Vitest 4.1, not 5" no longer holds; the whole repo can use Vitest 5.1.2. **Second, TypeScript must be pinned to `~6.0.3`**: npm `latest` is now `7.0.2` (the Go-native compiler), but `typescript-eslint@8.76.0` peers on `typescript >=4.8.4 <6.1.0`. A plain `npm i -D typescript` would install 7 and break linting. TS 6.0 also changes defaults (`strict: true`, `types: []`) and deprecates `baseUrl`, which the shadcn Vite guide still tells you to add. **Third, React Router is at v8** (`react-router@8.5.4`; `react-router-dom` is gone in v8). `createHashRouter` still exists and is exported from `react-router`, which matches the UI-SPEC's hash routing.

**Primary recommendation:** Build the skeleton as `packages/core` (Zod 4 schemas + pure rules, Vitest) → `apps/server` (Hono 5 Worker + `TableRoom` and `Directory` SQLite Durable Objects, Hibernation WebSockets, tested with `@cloudflare/vitest-plugin`) → `apps/desktop` (Vite 8 + React 19.3 + RTK 2.16 + React Router 8 hash router + Tailwind 4 + shadcn/Radix, with `src-tauri` holding only three keyring commands). Serve the web version from the same Worker (static assets, same origin). Prove the installed production build against the deployed Worker early (Wave 1 or 2), not at the end.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Rules: invite code format/normalize, message length, permissions `can()`, invite status, event merge, schemas | `packages/core` (pure TS) | Client + Worker import it | One function, two uses: the client counter and the server limit never diverge (UI-SPEC "Contador") |
| Device identity issue/verify (opaque token, SHA-256 hash at rest) | API/Backend: Worker + `Directory` DO | Client stores raw token | Server is the authority; raw token never stored server-side |
| Token storage on device | Tauri native shell (Rust `keyring` → Windows Credential Manager) | Browser: `localStorage` | ACCS-04 asks for the OS vault; the browser has none (Claude's Discretion) |
| Table, seats, invites lifecycle, event log, presence, WS fan-out | Durable Object `TableRoom` (one per table) | — | Single-threaded per table: `seq` and capacity checks are serialized for free |
| Invite code → table index, device → tables index ("Minhas mesas"), device display name | Durable Object `Directory` (single named instance) | — | Touched at create/join/rename/list, not on the message hot path |
| HTTP routing, CORS, auth middleware, rate limiting, WS upgrade forwarding | Worker (Hono) | — | Stateless edge; forwards to DOs via RPC (and `fetch` only for the WS upgrade) |
| Web version (PLAT-03) | CDN/Static: Worker static assets | — | Free and unlimited asset requests `[official]`; same origin as the API, so no CORS for the web |
| UI, routing (hash), client state (RTK), WS client + reconnect | Browser/Client (React SPA in WebView2 or browser) | — | SPA without SSR (D-01) |
| Last opened table, composer mode per table, non-secret prefs | Browser/Client (`localStorage`, also inside Tauri's WebView2) | — | Not secret; only the token goes to the vault |
| Installer build | CI (GitHub Actions, `windows-latest`) | — | Foundations: "CI building the installer" |

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Frontend (decisão de projeto, tomada nesta discussão)
- **D-01:** O frontend é **React** (não Vue). Substitui a restrição "frontend Vue 3 (`<script setup>`, Pinia)" do PROJECT.md, do `.claude/CLAUDE.md` e da `research/STACK.md`, que nasceu no init sem a autora ter comparado frameworks. Motivo da autora: React no portfólio (busca de vaga) e no plano de estudos. Continua: SPA sem SSR, Vite, regras em `packages/core` testadas com Vitest, mesmo frontend para web e mobile depois. — **Reversibility:** costly — depois da Fase 1, voltar para Vue reescreve toda a camada de UI (componentes, store, roteamento); hoje ainda não há código.
- **D-02:** Estado no cliente com **Redux Toolkit** (`@reduxjs/toolkit` + `react-redux`), escolhido sobre Zustand e Context+useReducer. Slices são casca fina: reducers chamam funções puras do `core` (ex.: `mergeEvents`), sem regra de negócio dentro. Cada evento do servidor vira uma action nomeada (visível no Redux DevTools). O serviço de WebSocket fica fora do React e faz `store.dispatch(...)`. Dependências novas: aprovação da autora na hora de instalar continua obrigatória. — **Reversibility:** costly — trocar a lib de estado toca todo componente que lê ou despacha.
- **D-03:** A pesquisa da fase deve rever o resto da stack do cliente que assumia Vue: roteador (pesquisa recomendava hash history; em React, ver `createHashRouter` do React Router ou equivalente), plugin do Vite para React, ESLint para React, padrão de SCSS por componente (CSS Modules em `.module.scss` ou SCSS global com tokens). Pinia 3 vs 4 deixa de existir como bloqueio.
- **D-24:** O projeto inteiro (cliente, servidor e `core`) é **TypeScript**, não JavaScript. Substitui a restrição "JavaScript (TypeScript só se o projeto adotar)" do PROJECT.md e do `.claude/CLAUDE.md`. Motivo da autora: padrão em vaga de React e checagem em tempo de compilação do contrato entre cliente, servidor e `core`. Tipos derivados dos schemas Zod (`z.infer`), sem escrever o tipo duas vezes; o Zod continua sendo a validação em tempo de execução (a fronteira de segurança). O modo estrito pode começar menos rígido e apertar depois; a pesquisa escolhe a configuração. — **Reversibility:** costly — depois da Fase 1, voltar para JS mexe em todo arquivo e no build dos três pacotes.
- **D-25:** Estilo com **Tailwind CSS** (não SCSS). Substitui a restrição "SCSS com tokens". Os tokens de design (cores, espaçamento, fontes) ficam como **variáveis CSS** ligadas ao tema do Tailwind, para o tema por campanha da Fase 5 trocar em tempo de execução. Sem CSS-in-JS. A pesquisa confirma a versão e a integração com o Vite. — **Reversibility:** costly — as classes ficam espalhadas no JSX de todos os componentes.

#### Identidade e primeira abertura
- **D-04:** Há um **nome padrão por aparelho** (identidade do aparelho, ACCS-04), pedido na primeira abertura e usado em todas as mesas, com opção de trocar. O **nome da personagem é por campanha**, mas só chega com a ficha (Fase 4); o modelo de dados do assento não deve impedir isso.
- **D-05:** O fluxo da primeira abertura (pedir o nome, criar mesa, entrar com código, em que ordem e com que cara) **só se decide depois de pesquisar UI/UX de apps desse tipo**, no `/gsd-ui-phase 1`. O planner não deve inventar esse fluxo: usar o que o UI-SPEC definir.
- **D-06:** Uma pessoa (aparelho) pode estar em **várias mesas** já na Fase 1, inclusive mestre numa e jogadora noutra. Precisa de uma lista das minhas mesas.

#### Feed
- **D-07:** Na Fase 1 o feed mostra o **nome do jogador** (o nome padrão); não há nome de personagem ainda.
- **D-08:** Ação e fala da personagem são **dois tipos de mensagem** (`action` e `speech`), escolhidos por um seletor junto da caixa de texto; fala e ação têm aparência diferente no feed. Narração do mestre é um terceiro tipo.
- **D-09:** O mestre **só narra** na Fase 1; fala de NPC vai dentro do texto da narração.
- **D-10:** Mensagens são **texto puro com quebras de linha**, sem Markdown e sem HTML. O texto do usuário nunca é renderizado como HTML (em React: nada de `dangerouslySetInnerHTML` com texto do usuário).
- **D-11:** Ao abrir a mesa, carrega **todo o feed** (as mesas de teste da Fase 1 são pequenas). Paginação, "carregar anteriores" e recuperação por `headSeq` são da Fase 2; não construir paginação aqui.
- **D-12:** Limite de **8.000 caracteres por mensagem**, um limite único para todos os tipos, validado no servidor (schema no `core`) e mostrado na interface com contador a partir de 80%. Base: nas 21 sessões jogadas no vault com o mestre IA, mediana de 921, p99 de 5.040 e máximo de 9.108 caracteres por texto do mestre; 8.000 corta só 0,2% e já cobre o mestre IA do v2. Mensagens da jogadora: mediana 133, p90 560.

#### Lobby e presença
- **D-13:** Ao reabrir, o app abre **na última mesa aberta**, com caminho visível de volta para a lista de mesas.
- **D-14:** "Online" = **com aquela mesa aberta e conectada** (socket aberto na sala). Presença sai do WebSocket da sala, sem presença global no Directory.
- **D-15:** A lista de participantes mostra **todos os assentos** com o papel (mestre ou jogador); quem está offline aparece esmaecido. Posição e visual da lista ficam para o UI-SPEC.
- **D-16:** O feed só registra a **primeira entrada** de cada participante ("Fulano entrou na mesa"); ficar online ou offline aparece só na lista.

#### Convite e endereço
- **D-17:** Código de convite com **6 caracteres em dois grupos de 3** (ex.: `K7M-3QX`), alfabeto sem caracteres ambíguos (sem 0/O, 1/I/L); ao digitar, ignora maiúscula/minúscula e hífen.
- **D-18:** Validade padrão de **7 dias**; o mestre revoga a qualquer momento e pode gerar outro.
- **D-19:** **Um código para o grupo todo** (uso múltiplo até vencer, ser revogado ou a mesa encher). Convite vencido, revogado ou com a mesa cheia explica o motivo em pt-BR.
- **D-20:** O **link https do convite abre a versão web na tela de entrar com o código já preenchido**; o código também aparece escrito, para quem usa o app digitar. Botão "Abrir no app" e deep link só na Fase 3.
- **D-21:** Servidor e versão web no **subdomínio grátis da Cloudflare** (`*.workers.dev` / `*.pages.dev`). O endereço do servidor fica num único ponto de configuração, porque entra no build instalado e na CSP. — **Reversibility:** costly — depois que amigos instalam (Fase 3), trocar o endereço exige uma versão nova pelo updater; links de convite antigos quebram (vencem em 7 dias de qualquer forma).

#### Limites da mesa
- **D-22:** Até **6 jogadores + 1 mestre** por mesa, numa constante única no `core`. Mesa cheia: o código avisa em pt-BR.
- **D-23:** **Um mestre só** por mesa: quem cria a mesa ocupa o assento `role: gm` (`kind: human`).

### Claude's Discretion
- Onde a identidade fica na versão web (não há cofre do sistema no navegador). Sugestão da discussão: token no `localStorage` enviado em header `Authorization`, mantendo um caminho de autenticação igual ao do app; recuperação de assento é da Fase 2. A pesquisa pode escolher outro caminho (ex.: servir o SPA pelo próprio Worker, mesma origem) se for mais simples e seguro.
- Onde o mestre vê e revoga o convite ativo (tela da mesa ou configurações da mesa), dentro do que o UI-SPEC definir.
- Se a versão web é servida pelo Cloudflare Pages ou pelos static assets do próprio Worker.

### Deferred Ideas (OUT OF SCOPE)
- Configuração para o app reabrir na lista de mesas em vez da última mesa (depois da v1, junto com as configurações do app).
- Nome da personagem no feed — Fase 4, com a ficha.
- Fala de NPC com nome ("falando como") — Fase 6, junto com o cadastro de NPCs.
- Formatação de mensagem (Markdown simples) — exige parser + sanitizador aprovados; fase futura.
- Comestre e transferir o assento de mestre — fase futura; mexe no `visibleTo` e no papel da IA no v2.
- Domínio próprio para servidor e web — quando fizer sentido; o endereço fica num ponto só de configuração (D-21).

**Also out of this phase (CONTEXT.md §Phase Boundary):** sussurro, OOC, edição, capítulos, recuperação completa após reconexão e paginação (Fase 2); dados e deep link `rpgmesa://` (Fase 3); ficha, nome da personagem e escolha de modelo ao criar a mesa (Fase 4).

**Resolution of the three Claude's Discretion items (this research):**
1. **Web identity:** opaque token in `localStorage`, sent as `Authorization: Bearer` (one auth path for app and web). Same-origin hosting removes CORS for the web but does not by itself justify a second, cookie-based path. XSS is mitigated by D-10 (no HTML rendering) plus a strict CSP in `_headers`. See "Pattern 4".
2. **Where the GM revokes:** already fixed by the approved UI-SPEC (D1 "Convidar" dialog, opened from the S5 header and the GM empty state). Nothing left to choose.
3. **Web hosting:** Worker static assets in the same Worker as the API (not Pages). Reasons: one deploy, same origin, asset requests are free and unlimited `[official: developers.cloudflare.com/workers/static-assets/billing-and-limitations]`, and Hono v5 removed `hono/cloudflare-pages` and points to "Workers with static assets" `[official: hono docs/MIGRATION.md]`. Note: `.planning/PROJECT.md` Key Decisions line 81 still says "Cloudflare Pages"; update it when this is accepted.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description (REQUIREMENTS.md) | Research Support |
|----|-------------------------------|------------------|
| ACCS-02 | Mestre convida amigos por link ou código; o convite expira e pode ser revogado | Invite lifecycle in `TableRoom` (create/replace/revoke, 7-day expiry), code index in `Directory`, code alphabet/normalize in core, public rate-limited preview (Patterns 2, 3; Pitfalls 6, 7) |
| ACCS-03 | Amigo entra na mesa só com um nome de exibição, sem cadastro de e-mail e senha | Lazy device creation `POST /api/devices {displayName}` inside S2/S3 (UI-SPEC), join by code, seat `role: player` (Pattern 3) |
| ACCS-04 | Participante continua com a mesma identidade depois de fechar e reabrir o app (token do aparelho guardado no cofre do sistema) | `keyring 4.2.0` `v1::Entry` → Windows Credential Manager via 3 Tauri commands; browser adapter with `localStorage` (Pattern 4, Code Examples) |
| ACCS-07 | Participantes veem quem está online na mesa | Presence = set of hibernatable sockets in the room (`getWebSockets()` + attachments), broadcast on accept/close, heartbeat via `setWebSocketAutoResponse` (Pattern 2) |
| FEED-01 | Mestre publica narração no feed da sessão | Command `postMessage {type: 'narration'}` allowed only for `role: gm` by `core.can()` (Pattern 1) |
| FEED-02 | Jogador publica ação ou fala da personagem | Same command, `type: 'action' \| 'speech'`, only for `role: player` (D-08, D-09) |
| FEED-07 | Mensagens novas aparecem para todos os conectados sem recarregar | Hibernation WebSocket fan-out after the SQL write; client `partysocket/ws` reconnecting socket → `store.dispatch(eventsReceived)` → `core.mergeEvents` (Patterns 1, 2, 5) |
| PLAT-03 | O mesmo app abre no navegador como plano B | Same Vite build served by the Worker's static assets (`assets.directory`), platform adapter picks `browser` (Pattern 6) |
| PLAT-06 | Todo texto visível ao usuário está em pt-BR | Central `strings.ts`, error-code → pt-BR map, `lang="pt-BR"`, ESLint `no-restricted-syntax` guard against literal JSX text, NSIS installer language (Pattern 7, Pitfall 12) |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

From `./.claude/CLAUDE.md` (project) and the author's global `CLAUDE.md`, as they apply to Phase 1:

- **Stack (locked):** Tauri desktop app from v1; React + Redux Toolkit SPA (no SSR); TypeScript everywhere; Tailwind with tokens as CSS variables; Cloudflare Workers + Durable Objects (SQLite, one object per campaign) on the free plan; rules in the pure shared `core` package.
- **Code style:** code in English, every user-visible string in pt-BR. No inline CSS (`style={{...}}`) and no CSS-in-JS. Business rules in pure functions (no framework inside) tested with Vitest; the store is a thin shell that holds state, persists and delegates.
- **Dependencies:** every new dependency (npm package, crate, CLI run through `npx`) is approved by the author **before** install, with a short justification. This includes what `shadcn init`/`shadcn add` installs.
- **Git:** per the author's memory for this repo, commits are allowed directly; **push, merge and new dependencies still need approval**. No remote exists yet (`git remote -v` is empty), so creating the GitHub repo and the first push is an author action.
- **Never** read or edit `.env` files. If a secret is needed, name it and the author fills it in. (Recommendation below avoids server secrets entirely in Phase 1.)
- **Never** create `TASKS.md`/`todo.md` in the repo.
- **Windows 11 + Kaspersky:** warn before running a new executable that uses the network; suspect Kaspersky first if something hangs for no reason.
- **Hosting of commercial work** rule does not apply (personal project), but the free Cloudflare plan is the chosen host anyway.
- **GSD:** all repo changes go through GSD commands.
- **Vault Utils:** before creating a generic util, check `Work/Utils/` (done: `Utils/js/formatDate.js` is a pt-BR `Intl.DateTimeFormat` helper with a fixed `America/Sao_Paulo` zone; the UI-SPEC wants the device's zone, so adapt it by dropping `timeZone`. `Utils/scripts/rolar.py` is for Phase 3 dice, not this phase).
- **Outdated rows in CLAUDE.md:** the "Vitest 4.1, not 5.x, because of vitest-pool-workers" row is obsolete (see Summary). Vue/Pinia/Vue Router/SCSS/plain-JS rows are superseded by D-01..D-03, D-24, D-25.

## Standard Stack

All versions read from the npm registry / crates.io on 2026-12-15 `[registry]`. "Legitimacy" is the GSD package-legitimacy seam verdict (see the audit table below).

### Core

| Library | Version | Workspace | Purpose | Why Standard |
|---------|---------|-----------|---------|--------------|
| `react` / `react-dom` | 19.3.1 | desktop | UI | D-01. Released 2026-10-14 `[registry]` |
| `@reduxjs/toolkit` | 2.16.0 | desktop | Store, slices, thunks | D-02. Peers `react ^18 \|\| ^19`, `react-redux ^9` `[registry]` |
| `react-redux` | 9.3.1 | desktop | `Provider`, `useSelector.withTypes<>()` | D-02. `withTypes` present in the published types `[published-types]` |
| `react-router` | 8.5.4 | desktop | Hash router | `createHashRouter` and `RouterProvider` exported from `react-router` `[published-types]`; v8 dropped `react-router-dom` and requires `react@19.2.7+` and Node 22.22+ `[official: docs/upgrading/v7.md in react-router@8.5.4]` |
| `vite` | 8.4.4 | desktop | Dev server + bundler | Tauri's documented Vite path `[official: v2.tauri.app/start/frontend/vite]` |
| `@vitejs/plugin-react` | 6.3.1 | desktop | React Fast Refresh | Peer `vite ^8.0.0`; its Babel/compiler peers are optional `[registry]` |
| `tailwindcss` + `@tailwindcss/vite` | 4.3.5 | desktop | Styling with CSS-first config | D-25; plugin peers `vite ^5.2 \|\| ^6 \|\| ^7 \|\| ^8` `[registry]` |
| `typescript` | **6.0.3 (pin `~6.0.3`)** | root | Type checking | `typescript-eslint@8.76.0` peers `typescript >=4.8.4 <6.1.0`; npm `latest` is 7.0.2 `[registry]` |
| `zod` | 4.6.7 | core | Runtime validation of every input; `z.infer` types | D-24. Has `config({ jitless: true })` `[published-types]` |
| `hono` | 5.0.3 | server | Routing, CORS, error handling in the Worker | `hono/cors`, `hono/http-exception` exported in 5.0.3 `[registry exports]`; v5 is ESM-only and needs `moduleResolution: bundler` `[official: MIGRATION.md]` |
| `wrangler` | 4.173.1 | server (dev) | Local dev (workerd), `wrangler types`, deploy | Node `>=22.19.0` `[registry]` |
| `@tauri-apps/cli` | 2.13.1 | desktop (dev) | `tauri dev` / `tauri build` | Same minor as the core crate |
| `@tauri-apps/api` | 2.13.0 | desktop | `invoke`, `isTauri` from `@tauri-apps/api/core` | Both exported in 2.13.0 `[published-types]` |
| `tauri` (crate) / `tauri-build` | 2.13.1 / 2.8.1 | src-tauri | Desktop shell | ≥ 2.11.1 needed for CVE-2026-42184 (project PITFALLS) |
| `keyring` (crate) | 4.2.0 | src-tauri | Windows Credential Manager | Default feature `v1` enables `windows-native-keyring-store` `[official: docs.rs/crate/keyring/4.2.0/features]` |
| `serde` (crate) | 1.0.230 | src-tauri | Required by Tauri commands | Standard |

### Supporting

| Library | Version | Workspace | Purpose | When to Use |
|---------|---------|-----------|---------|-------------|
| `partysocket` | 1.3.0 | desktop | Reconnecting WebSocket (`partysocket/ws` default export `ReconnectingWebSocket`) | Always. URL may be `() => Promise<string>`, so each reconnect fetches a fresh WS ticket `[published-types]`. Its `react` peer is optional `[registry]` |
| `radix-ui` | 1.8.4 | desktop | Primitives behind shadcn (Dialog, AlertDialog, Sheet, ToggleGroup, Tooltip...) | UI-SPEC registry list |
| `lucide-react` | 1.92.0 | desktop | Icons named in the UI-SPEC | UI-SPEC |
| `class-variance-authority` 0.7.1, `clsx` 2.1.1, `tailwind-merge` 3.7.3, `tw-animate-css` 1.5.0 | — | desktop | shadcn component plumbing | Installed by `shadcn init` |
| `shadcn` (CLI, run via `npx shadcn@4.24.1`) | 4.24.1 | — (not a dependency) | Generates component source | Runs `npx`, which downloads the CLI: needs approval |
| `vitest` | 5.1.2 | root | Test runner for all three workspaces (`test.projects`) | Peers `vite ^6.4 \|\| ^7 \|\| ^8`, Node `^22.12 \|\| ^24 \|\| >=26` `[registry]` |
| `@cloudflare/vitest-plugin` | 1.11.3 | server (dev) | Runs tests inside workerd with real Durable Objects | Replaces the deprecated `@cloudflare/vitest-pool-workers`; peers `vitest ^4.1.0 \|\| ^5.0.0` `[registry]`; docs: `cloudflareTest()` Vite plugin `[official]` |
| `@testing-library/react` 16.3.3, `@testing-library/dom` 10.4.2, `@testing-library/user-event` 14.6.15 | — | desktop (dev) | Component tests (feed renders text, composer keys, counter) | Client tests |
| `@testing-library/jest-dom` | **8.0.0** (with Vitest 5) | desktop (dev) | DOM matchers | 8.0.0 peers `vitest >=5 <6`; with Vitest 4 use 7.0.1 instead `[registry]` |
| `jsdom` | 31.3.0 | desktop (dev) | DOM for Vitest | Node `^22.22.2 \|\| ^24.15.0 \|\| >=26` `[registry]` |
| `eslint` 10.17.0, `@eslint/js` 10.0.1, `typescript-eslint` 8.76.0, `eslint-plugin-react-hooks` 7.1.1, `eslint-plugin-react-refresh` 0.5.8, `globals` 17.15.0 | — | root (dev) | Flat config lint | `reactHooks.configs.flat.recommended`; `import { reactRefresh } from "eslint-plugin-react-refresh"` + `reactRefresh.configs.vite()` `[official: published READMEs]` |
| `prettier` | 3.10.3 | root (dev) | Format | Author's standard tooling |
| `@types/react` 19.3.4, `@types/react-dom` 19.3.0, `@types/node` 26.6.12 | — | dev | Types | `@types/node` for `vite.config.ts` only |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Vitest 5.1.2 | Vitest 4.1.12 (+ jest-dom 7.0.1) | Both work with `@cloudflare/vitest-plugin` 1.11.3. Vitest 5 is the current major; 4.1 only if something in the toolchain turns out to need it |
| Hono 5.0.3 | Hono 4.13.27 (`latest-4`) | v5.0.0 shipped 2026-12-08 and already has 3 patches; v4.13 is mature. For ~12 routes + CORS the v5 surface is small. Start on v5 to avoid a migration later; drop to 4.13 if a v5 bug blocks |
| Opaque device token (hash in `Directory`) | JWT via `jose` 6.3.1 | JWT verifies statelessly in the Worker (no `Directory` hop per request) but adds a dependency and a Worker secret to manage (`wrangler secret`, `.dev.vars`, CI). Opaque tokens need no secret and revocation is a row delete. At 2-7 users the extra DO hop is irrelevant |
| Worker static assets | Cloudflare Pages | Pages means a second project/deploy and a cross-origin API (CORS for the web too). Hono v5 dropped its Pages adapter |
| `partysocket/ws` | Hand-written reconnect loop | Backoff, connection timeout and reconnect races are easy to get wrong (see Don't Hand-Roll) |
| shadcn/ui (author decision, UI-SPEC) | — | Locked by the UI-SPEC |
| `@hono/zod-validator` 0.9.1 | `schema.safeParse(await c.req.json())` in each handler | The helper saves a few lines but is one more dependency. Not needed |
| `@cloudflare/workers-types` | `wrangler types` output (`worker-configuration.d.ts`) | Cloudflare's test docs use the `wrangler types` file. No extra package |

**Installation (for the approval gate; exact pins, run only after the author approves):**
```bash
# root (npm workspaces)
npm i -D typescript@6.0.3 vitest@5.1.2 eslint@10.17.0 @eslint/js@10.0.1 typescript-eslint@8.76.0 globals@17.15.0 prettier@3.10.3

# packages/core
npm i -w packages/core zod@4.6.7

# apps/server
npm i -w apps/server hono@5.0.3
npm i -w apps/server -D wrangler@4.173.1 @cloudflare/vitest-plugin@1.11.3

# apps/desktop
npm i -w apps/desktop react@19.3.1 react-dom@19.3.1 @reduxjs/toolkit@2.16.0 react-redux@9.3.1 react-router@8.5.4 partysocket@1.3.0 @tauri-apps/api@2.13.0
npm i -w apps/desktop -D vite@8.4.4 @vitejs/plugin-react@6.3.1 tailwindcss@4.3.5 @tailwindcss/vite@4.3.5 @tauri-apps/cli@2.13.1 @types/react@19.3.4 @types/react-dom@19.3.0 @types/node@26.6.12 eslint-plugin-react-hooks@7.1.1 eslint-plugin-react-refresh@0.5.8 @testing-library/react@16.3.3 @testing-library/dom@10.4.2 @testing-library/user-event@14.6.15 @testing-library/jest-dom@8.0.0 jsdom@31.3.0
# then: npx shadcn@4.24.1 init  (installs radix-ui, lucide-react, class-variance-authority, clsx, tailwind-merge, tw-animate-css)
#       npx shadcn@4.24.1 add button input label textarea card badge avatar separator skeleton tooltip dialog alert-dialog sheet toggle-group

# apps/desktop/src-tauri/Cargo.toml (crates.io)
# tauri = "2.13.1", tauri-build = "2.8.1" (build-dependency), keyring = "4.2.0", serde = { version = "1", features = ["derive"] }, serde_json = "1"
```

### Single approval table (every direct dependency Phase 1 installs)

| # | Package | Version | Workspace | Kind | Purpose (one line) | Notable transitive / install concern |
|---|---------|---------|-----------|------|--------------------|--------------------------------------|
| 1 | typescript | 6.0.3 | root | dev | Type checking (D-24) | Must not float to 7.x |
| 2 | vitest | 5.1.2 | root | dev | Tests for all workspaces | Pulls `vite` |
| 3 | eslint | 10.17.0 | root | dev | Lint | — |
| 4 | @eslint/js | 10.0.1 | root | dev | Base rules | — |
| 5 | typescript-eslint | 8.76.0 | root | dev | TS lint | Peer `typescript <6.1.0` |
| 6 | globals | 17.15.0 | root | dev | Browser/worker globals for ESLint | — |
| 7 | prettier | 3.10.3 | root | dev | Format | — |
| 8 | zod | 4.6.7 | core | prod | Schemas + validation | — |
| 9 | hono | 5.0.3 | server | prod | Routing + CORS | — |
| 10 | wrangler | 4.173.1 | server | dev | Dev/deploy/types | Installs `workerd` (native binary, **postinstall `node install.js`**) and `esbuild` (**postinstall**). Both are the vendors' platform-binary selectors. `workerd.exe` is a new networked executable on the author's machine (Kaspersky, see Environment) |
| 11 | @cloudflare/vitest-plugin | 1.11.3 | server | dev | Workers/DO integration tests | Bundles `miniflare 5.20261208.1` (same as wrangler 4.173.1) |
| 12 | react / react-dom | 19.3.1 | desktop | prod | UI | — |
| 13 | @reduxjs/toolkit | 2.16.0 | desktop | prod | State | Brings `immer`, `redux`, `reselect`, `redux-thunk` |
| 14 | react-redux | 9.3.1 | desktop | prod | React bindings | — |
| 15 | react-router | 8.5.4 | desktop | prod | Hash routing | — |
| 16 | partysocket | 1.3.0 | desktop | prod | Reconnecting WS | `event-target-polyfill` |
| 17 | @tauri-apps/api | 2.13.0 | desktop | prod | `invoke`, `isTauri` | — |
| 18 | vite | 8.4.4 | desktop | dev | Bundler | Rolldown native binary via optionalDependencies |
| 19 | @vitejs/plugin-react | 6.3.1 | desktop | dev | React plugin | — |
| 20 | tailwindcss + @tailwindcss/vite | 4.3.5 | desktop | dev | Styling | `@tailwindcss/oxide` native binary (optionalDependencies, no install script) |
| 21 | @tauri-apps/cli | 2.13.1 | desktop | dev | Tauri build | Native `.node` binary; first `tauri build` **downloads NSIS** tooling (network) |
| 22 | @types/react, @types/react-dom, @types/node | 19.3.4 / 19.3.0 / 26.6.12 | desktop | dev | Types | — |
| 23 | eslint-plugin-react-hooks | 7.1.1 | desktop | dev | Hooks rules | Pulls `@babel/core`, `zod` |
| 24 | eslint-plugin-react-refresh | 0.5.8 | desktop | dev | HMR-safe exports | — |
| 25 | @testing-library/react, /dom, /user-event, /jest-dom | 16.3.3 / 10.4.2 / 14.6.15 / 8.0.0 | desktop | dev | Component tests | — |
| 26 | jsdom | 31.3.0 | desktop | dev | Test DOM | Optional peer `@napi-rs/canvas` not needed |
| 27 | shadcn CLI (via `npx`, not saved) | 4.24.1 | — | tool | Generate components | `npx` download |
| 28 | radix-ui, lucide-react, class-variance-authority, clsx, tailwind-merge, tw-animate-css | 1.8.4 / 1.92.0 / 0.7.1 / 2.1.1 / 3.7.3 / 1.5.0 | desktop | prod | Installed by `shadcn init/add` | — |
| 29 | tauri (crate), tauri-build (crate) | 2.13.1 / 2.8.1 | src-tauri | prod/build | Shell | First `cargo build` downloads hundreds of crates from crates.io |
| 30 | keyring (crate) | 4.2.0 | src-tauri | prod | Credential Manager | Pulls `keyring-core` + `windows-native-keyring-store` |
| 31 | serde, serde_json (crates) | 1.0.230 / 1.0.157 | src-tauri | prod | Command (de)serialization | — |

**Not installed in Phase 1 (deliberately):** `jose` (opaque tokens instead), `@hono/zod-validator`, `@cloudflare/workers-types`, `prettier-plugin-tailwindcss` (optional nicety; seam could not read its download count), any Tauri plugin (no updater/deep-link/notification until Phase 3/7), `tauri-plugin-opener` (no external links in Phase 1).

## Package Legitimacy Audit

Seam: `gsd-tools query package-legitimacy check` (npm and crates), run 2026-12-15. Every `SUS` below has the reason **`too-new`**: the latest release is days old (e.g. `vite@8.4.4` published the same day). These are mainstream packages with 3.8M to 740M weekly downloads and official repos. The flag is about the age of the latest release, not the package.

| Package | Registry | Latest release age | Weekly downloads | Source repo | Verdict | Disposition |
|---------|----------|--------------------|------------------|-------------|---------|-------------|
| react, react-dom | npm | 2 mo | 295M / 280M | github.com/react/react | OK | Approved |
| @types/react | npm | 1 day | 270M | DefinitelyTyped | SUS (too-new) | Flagged: cooldown pin 19.3.3 also fine |
| @types/react-dom | npm | 3 mo | 226M | DefinitelyTyped | OK | Approved |
| vite | npm | 0 days | 317M | github.com/vitejs/vite | SUS (too-new) | Flagged: cooldown alternative 8.4.1 (2026-12-02) |
| @vitejs/plugin-react | npm | 13 days | 156M | vitejs/vite-plugin-react | SUS (too-new) | Flagged |
| typescript (6.0.3) | npm | 8 mo | 489M | microsoft/TypeScript | OK | Approved |
| @reduxjs/toolkit | npm | 16 days | 55M | reduxjs/redux-toolkit | SUS (too-new) | Flagged |
| react-redux | npm | 7 wk | 68M | reduxjs/react-redux | OK | Approved |
| react-router | npm | 6 days | 85M | remix-run/react-router | SUS (too-new) | Flagged: cooldown alternative 8.5.3 |
| tailwindcss, @tailwindcss/vite | npm | 6 wk | 201M / 78M | tailwindlabs/tailwindcss | OK | Approved |
| zod | npm | 2 mo | 492M | colinhacks/zod | OK | Approved |
| partysocket | npm | 6 mo | 5.5M | cloudflare/partykit | OK | Approved |
| hono | npm | 1 day | 128M | honojs/hono | SUS (too-new) | Flagged: v5 line is 7 days old; fallback 4.13.27 |
| wrangler | npm | 5 days | 55M | cloudflare/workers-sdk | SUS (too-new) | Flagged: cooldown alternative 4.171.1 |
| @cloudflare/vitest-plugin | npm | 5 days | 3.8M | cloudflare/workers-sdk | SUS (too-new) | Flagged: cooldown alternative 1.10.4 |
| vitest | npm | 3 wk | 209M | vitest-dev/vitest | SUS (too-new) | Flagged |
| @tauri-apps/cli | npm | 3 days | 5.1M | tauri-apps/tauri | SUS (too-new) | Flagged: cooldown alternative 2.13.0 |
| @tauri-apps/api | npm | 17 days | 5.3M | tauri-apps/tauri | SUS (too-new) | Flagged |
| radix-ui | npm | 8 days | 31M | radix-ui/primitives | SUS (too-new) | Flagged |
| lucide-react | npm | 0 days | 152M | lucide-icons/lucide | SUS (too-new) | Flagged: cooldown alternative 1.88.0 |
| class-variance-authority, clsx | npm | 2 yr | 93M / 188M | joe-bell/cva, lukeed/clsx | OK | Approved |
| tailwind-merge | npm | 14 days | 126M | dcastil/tailwind-merge | SUS (too-new) | Flagged |
| tw-animate-css | npm | 0 days | 54M | Wombosvideo/tw-animate-css | SUS (too-new) | Flagged: cooldown alternative 1.4.0 |
| shadcn | npm | 11 days | 19M | shadcn-ui/ui | SUS (too-new) | Flagged |
| eslint | npm | 4 days | 226M | eslint/eslint | SUS (too-new) | Flagged: cooldown alternative 10.16.0 |
| @eslint/js | npm | 10 mo | 190M | eslint/eslint | OK | Approved |
| typescript-eslint | npm | 1 day | 129M | typescript-eslint | SUS (too-new) | Flagged: cooldown alternative 8.75.0 |
| eslint-plugin-react-hooks, eslint-plugin-react-refresh | npm | 8 mo / 1 mo | 125M / 33M | facebook/react, ArnaudBarre | OK | Approved |
| globals, prettier | npm | 14 days / 1 day | 337M / 209M | sindresorhus, prettier | SUS (too-new) | Flagged |
| @testing-library/react, /dom | npm | 4 mo / 3 mo | 109M / 135M | testing-library | OK | Approved |
| @testing-library/user-event, /jest-dom | npm | 5 days / 4 wk | 102M / 109M | testing-library | SUS (too-new) | Flagged |
| jsdom | npm | 2 days | 178M | jsdom/jsdom | SUS (too-new) | Flagged |
| @types/node | npm | 5 days | 740M | DefinitelyTyped | SUS (too-new) | Flagged |
| tauri, tauri-build, keyring, serde, serde_json | crates.io | — | 1.8M-41M/wk | tauri-apps, open-source-cooperative/keyring-rs, serde-rs | OK | Approved |

**Packages removed due to [SLOP] verdict:** none.
**Packages flagged as suspicious [SUS]:** all flagged rows above `[WARNING: flagged as suspicious (too-new) — verify before using.]` The planner puts **one** `checkpoint:human-verify` before the install wave: the author approves the table above and chooses between (a) the exact pins listed (newest) or (b) the "cooldown" pins (newest release that is ≥ 7 days old, listed in the table). Option (b) is a cheap supply-chain habit (a compromised release is usually caught within days) and none of the cooldown versions changes an API used here.

*Version numbers come from `npm view` / crates.io API reads today `[registry]`; APIs were cross-checked against official docs or the published type files of these exact versions where noted.*

## Architecture Patterns

### System Architecture Diagram

```
 Player/GM (beginner)
   │  types code+name / message
   ▼
 ┌───────────────────────── React SPA (same build: Tauri WebView2 | browser) ─────────────────────────┐
 │ Screens S1..S5, D1, D2 (UI-SPEC)  ──dispatch──▶  RTK store (thin slices) ──calls──▶ @rpg/core      │
 │        ▲ useSelector                                  ▲ eventsReceived/presenceChanged             │
 │        │                                              │                                            │
 │  api client (fetch + Bearer token) ◀── platform adapter (tauri: invoke keyring │ browser: localStorage)
 │  ws service (partysocket/ws, outside React) ─────────┘                                            │
 └───────┬──────────────────────────────────────────────▲──────────────────────────────────────────┘
         │ HTTPS POST/GET /api/*  (commands, snapshot,   │ WSS /api/tables/:id/ws?t=<ticket>
         │ ws-ticket)  Origin: http://tauri.localhost     │ (server → client events, presence)
         │ or same-origin (web)                           │
         ▼                                                │
 ┌──────────────────────── Cloudflare Worker (Hono) ──────┴─────────────────────────────────────────┐
 │ static assets: "/" → SPA (web version, free)   run_worker_first: ["/api/*"]                      │
 │ cors(allowlist) → rateLimit(IP) → auth(Bearer → Directory.verifyToken) → route                    │
 │   decision: create device │ create table │ invite preview/join │ invite mgmt │ post msg │ ws        │
 └────────┬───────────────────────────────────┬──────────────────────────────────────────────────────┘
          │ RPC                                │ RPC (commands)        │ fetch (WS upgrade only)
          ▼                                    ▼                       ▼
 ┌──────── Directory DO (1) ────────┐   ┌──────── TableRoom DO (1 per table, idFromName/getByName) ────────┐
 │ devices(token_hash, name)        │   │ SQLite: meta, seats, invites, events(seq, client_cmd_id), tickets │
 │ invite_codes(code → table_id)    │   │ validate (core schemas) → can(seat, cmd) → INSERT event (seq++)  │
 │ memberships(device → tables)     │   │ → broadcast to ctx.getWebSockets() (hibernation)                 │
 └──────────────────────────────────┘   │ presence = sockets' attachments; auto-response ping/pong          │
                                        └───────────────────────────────────────────────────────────────────┘
```

Primary flow (FEED-01/02/07): composer → `POST /api/tables/:id/messages {type, text, clientCmdId}` → Worker auth → `room.postMessage(deviceId, cmd)` → room validates with core, checks `can()`, inserts the event (or returns the existing one for a repeated `clientCmdId`), broadcasts `{v:1, type:'events', events:[e]}` to every socket → each client `dispatch(eventsReceived)` → `mergeEvents` dedupes by `seq` → feed re-renders.

### Recommended Project Structure

```
RPGProject/
├── package.json              # "workspaces": ["packages/*", "apps/*"], scripts: lint, typecheck, test, build, deploy
├── tsconfig.base.json        # shared strict settings (TS 6 defaults + explicit flags)
├── vitest.config.ts          # test.projects: ["packages/core", "apps/server", "apps/desktop"]
├── eslint.config.js          # flat config for all workspaces
├── .github/workflows/ci.yml  # lint+typecheck+test (ubuntu) ; tauri build NSIS (windows) + upload-artifact
├── packages/core/            # @rpg/core — pure TS, imported as source ("exports": {".": "./src/index.ts"})
│   └── src/
│       ├── limits.ts         # MAX_PLAYERS=6, MAX_MESSAGE_CHARS=8000, INVITE_TTL_DAYS=7, name limits
│       ├── text.ts           # countChars(), normalizeText()
│       ├── invite.ts         # INVITE_ALPHABET, normalizeInviteCode(), isValidInviteCode(), formatInviteCode(), generateInviteCode(rng), inviteStatus(invite, now, seatCount)
│       ├── seats.ts          # Seat type, can(seat, action)
│       ├── events.ts         # TableEvent schema/type, mergeEvents()
│       ├── commands.ts       # Zod schemas for every HTTP body (createDevice, createTable, postMessage, ...)
│       ├── errors.ts         # ErrorCode union shared with the client's pt-BR map
│       └── index.ts
├── apps/server/              # Worker
│   ├── wrangler.jsonc        # DO bindings + "exports" (sqlite), assets → ../desktop/dist, ratelimits
│   ├── src/index.ts          # Hono app + export TableRoom, Directory
│   ├── src/http/             # routes, auth middleware, cors config
│   ├── src/rooms/TableRoom.ts
│   ├── src/rooms/Directory.ts
│   ├── src/rooms/migrations.ts
│   └── test/                 # vitest-plugin tests (+ tsconfig with "@cloudflare/vitest-plugin/types")
└── apps/desktop/
    ├── index.html            # <html lang="pt-BR">, <title>Mesa de RPG</title>
    ├── public/_headers       # CSP for the web version (Worker static assets)
    ├── vite.config.ts
    ├── components.json       # shadcn
    ├── src/
    │   ├── config.ts         # SERVER_URL (the single config point, D-21)
    │   ├── strings.ts        # all pt-BR text + error-code map
    │   ├── platform/         # index.ts (pick), tauri.ts, browser.ts
    │   ├── services/         # api.ts (fetch), socket.ts (partysocket, dispatches to store)
    │   ├── store/            # store.ts, hooks.ts, slices: identity, tables, table (feed/seats/presence), connection
    │   ├── routes/           # router.tsx (createHashRouter) + screens S1..S5
    │   ├── features/         # feed/, composer/, participants/, invite/, identity/
    │   ├── components/ui/    # shadcn output
    │   └── index.css         # @import "tailwindcss"; tokens :root; @theme inline
    └── src-tauri/            # Cargo.toml, tauri.conf.json, capabilities/default.json, src/lib.rs (3 keyring commands)
```

### Pattern 1: Per-table event log with idempotent commands (TableRoom)

**What:** Every visible change is one row in `events` with a server-assigned `seq` (monotonic per table) and the author's `client_cmd_id`. Repeating a command with the same `clientCmdId` returns the stored event and never inserts a second one. Clients never send `seq` or timestamps.
**When to use:** All Phase 1 writes that appear in the feed: `table.created`, `member.joined` (first join only, D-16), `narration`, `action`, `speech`.
**Key rules:**
- Keep each room method **synchronous between reading and writing SQL** (`ctx.storage.sql.exec` is synchronous). An `await` on another object (e.g. `Directory`) in the middle of a decision opens the input gate and lets another request interleave (Pitfall 3).
- Use `ctx.storage.transactionSync(() => ...)` when one command writes several rows (e.g. join = seat + event). "The callback must complete synchronously" and `sql.exec()` cannot run `BEGIN TRANSACTION`/`SAVEPOINT` `[official: DO SQLite storage API]`.
- Bind values with `?` placeholders only `[official]`.
- Include an `audience TEXT NOT NULL DEFAULT 'table'` column now. Phase 2 adds `visibleTo` and whispers; adding the column today avoids a migration then.
- Store the **seat id**, not the display name, in events. The feed shows the seat's current name (UI-SPEC D2: renaming changes old messages too).

```ts
// apps/server/src/rooms/TableRoom.ts — illustrative skeleton [ASSUMED names; APIs from official docs]
import { DurableObject } from "cloudflare:workers";
import { postMessageSchema, can, countChars, MAX_MESSAGE_CHARS } from "@rpg/core";

export class TableRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => runMigrations(ctx.storage.sql));   // keep constructor work small
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong")); // heartbeat without waking
  }

  postMessage(deviceId: string, raw: unknown) {
    const cmd = postMessageSchema.parse(raw);                 // Zod: type, text, clientCmdId
    const seat = this.seatOf(deviceId);                       // throws not_member
    if (!can(seat, cmd.type)) throw new AppError("forbidden");
    const existing = this.ctx.storage.sql
      .exec("SELECT * FROM events WHERE seat_id = ? AND client_cmd_id = ?", seat.id, cmd.clientCmdId)
      .toArray()[0];
    if (existing) return toEvent(existing);                   // idempotent retry
    const row = this.ctx.storage.sql.exec(
      "INSERT INTO events (type, seat_id, body, audience, client_cmd_id, created_at) VALUES (?, ?, ?, 'table', ?, ?) RETURNING *",
      cmd.type, seat.id, cmd.text, cmd.clientCmdId, Date.now(),
    ).one();
    const event = toEvent(row);
    this.broadcast({ v: 1, type: "events", events: [event] });
    return event;
  }
}
```

### Pattern 2: WebSocket Hibernation + presence

**What:** The room accepts sockets with `this.ctx.acceptWebSocket(server, [seatId])` and stores identity with `ws.serializeAttachment({ seatId })` (max 16,384 bytes) `[official: DO WebSockets best practices]`. Broadcast = loop over `this.ctx.getWebSockets()`. Presence = distinct `seatId`s of open sockets, broadcast on accept and on `webSocketClose`, never written to the event log (D-14, D-16).
**Facts that shape the code** `[official: DO State API + WebSockets best practices]`:
- After hibernation "the Durable Object is re-initialized and its `constructor` runs": in-memory maps are gone, so read identity from `deserializeAttachment()`, never from a field.
- `setTimeout`/`setInterval` prevent hibernation. Use the auto-response: `setWebSocketAutoResponse(pair)` answers `"ping"` with `"pong"` without waking the object, and `getWebSocketAutoResponseTimestamp(ws)` tells when a socket last pinged. The client pings every ~25 s. When computing presence, treat a socket whose last ping is older than ~60 s as gone and close it.
- `getWebSockets()` may still include a socket in `CLOSING` state: filter on `readyState` when computing presence.
- "When a hibernatable WebSocket receives a Close frame, reply with `close()` in `webSocketClose()`".
- Limits: 10 tags per socket, 256 chars per tag, 32,768 sockets per object.

**WS authentication (browsers cannot set headers on a WebSocket):** one-time ticket.
1. `POST /api/tables/:id/ws-ticket` (Bearer) → Worker resolves the device → `room.issueTicket(deviceId)` checks membership, stores a random 32-byte ticket in SQL with a 60 s expiry, returns it.
2. Client connects `wss://<host>/api/tables/:id/ws?t=<ticket>`. The Worker forwards the upgrade with `stub.fetch(request)` (RPC cannot carry the upgrade; "if you need to send a Request and return a Response, use the fetch handler" `[official]`).
3. The room consumes the ticket (single use), accepts the socket and attaches the seat.
`partysocket/ws` takes the URL as `() => Promise<string>`, so every reconnect gets a fresh ticket `[published-types]`. A single-use, 60-second ticket in the query string is acceptable where a long-lived token is not (the project ARCHITECTURE forbids the token itself in the URL).

**Phase 1 reconnect (not the Phase 2 catch-up):** on every `open`, fetch `GET /api/tables/:id/snapshot` (whole feed, D-11) and dispatch it. Order: open the socket **first**, then fetch the snapshot. `mergeEvents` dedupes and sorts by `seq`, so events that arrive on the socket during the fetch are not lost or duplicated. Phase 2 replaces the full snapshot with `after=headSeq`.

### Pattern 3: Directory vs TableRoom split

| Data | Lives in | Why |
|------|----------|-----|
| `devices(id, token_hash, display_name, created_at)` | Directory | Global identity; the token is looked up by hash |
| `invite_codes(code PK, table_id)` | Directory | Turns a typed code into a table id (needed before you know which room to ask) |
| `memberships(device_id, table_id, table_name, role, joined_at)` | Directory | "Minhas mesas" list (D-06) without fanning out to every room |
| `seats(id, device_id, role, kind, display_name, joined_at)`, `invites(code, created_at, expires_at, revoked_at)`, `events`, `ws_tickets` | TableRoom | All table rules in one single-threaded place |

- **Invite status is decided in the room**, by a pure `core.inviteStatus(invite, now, playerCount)` → `ok | expired | revoked | full`. The Directory only maps code → table. "Gerar código novo" = revoke the old invite + create a new one in one room method (UI-SPEC D1), then update the Directory index.
- **Cross-object writes are not atomic.** Write the authoritative row in the room first (join = seat + `member.joined` event), then upsert the Directory index. Make both idempotent, so a client retry repairs a half-done join: the room returns "already a member" and the Directory upsert runs again. Joining with a code for a table the device is already in opens S5 directly (UI-SPEC).
- **Create table idempotency:** derive nothing from the client. Use `Directory.reserveTable(deviceId, clientCmdId)`, which returns the same new table id for a repeated `clientCmdId`, then `room.init(...)`, which is idempotent.
- **Rename (D2):** `PATCH /api/devices/me` updates the Directory, then calls `room.renameSeat(deviceId, name)` for each table in the device's memberships. Each room broadcasts the updated seats (not a feed event).
- Address rooms with `env.TABLE_ROOM.getByName(tableId)`; call methods on the stub (RPC, compatibility date ≥ 2024-04-03; exceptions propagate to the caller without a stack trace) `[official]`. Map thrown `AppError(code)` to HTTP status + `{ error: code }` in one Hono `onError`.

### Pattern 4: Device identity and the platform adapter

- `POST /api/devices { displayName }` (rate-limited) → Directory creates `deviceId` + a 32-byte random token from `crypto.getRandomValues`, stores **SHA-256(token)** via `crypto.subtle.digest`, returns the raw token once. Requests send `Authorization: Bearer <token>`; the Worker hashes and looks it up. No passwords, no email (ACCS-03). Revocation (Phase 2 recovery) = delete the row.
- **Lazy creation:** the device is created on the first submit of S2 or S3, which carry the name field (UI-SPEC "registro preguiçoso"). There is no separate name screen.
- **Platform adapter interface** (one file per implementation, picked once at startup with `isTauri()` from `@tauri-apps/api/core` `[published-types]`):

```ts
// apps/desktop/src/platform/types.ts [ASSUMED shape]
export interface Platform {
  kind: "tauri" | "browser";
  tokenStore: { get(): Promise<string | null>; set(token: string): Promise<void>; clear(): Promise<void> };
}
```

- **Tauri implementation:** three commands in Rust using `keyring::v1::Entry` `[official: docs.rs keyring 4.2.0]`: `Entry::new(service, username) -> Result<Self>`, `set_password(&self, &str)`, `get_password(&self) -> Result<String>`, `delete_credential(&self)`. A missing entry is `Error::NoEntry` (map it to `None`). `Error::NoDefaultStore` means "the platform-specific credential store could not be initialized". On Windows the store is the Windows Credential Manager. Use the app identifier as `service`, and **put the server host in `username`** (e.g. `device-token@<host>`) so a dev token (`localhost:8787`) is never sent to production. App-registered commands are callable from all windows by default; no capability entry is needed `[official: v2.tauri.app/security/capabilities, via search]`.
- **Browser implementation:** `localStorage` under a key that includes the server host. Risk accepted and mitigated: D-10 plain text rendering, a strict CSP via `public/_headers`, no third-party scripts.
- **Non-secret client state** (last opened table for D-13, `lastOpenedAt` per table for the S4 order, composer mode per table): `localStorage` in both platforms (it persists inside Tauri's WebView2 profile). Never change `app.windows[].useHttpsScheme` (default `false` → origin `http://tauri.localhost`): "Changing this value between releases will change the IndexedDB, cookies and localstorage location" `[official: Tauri config reference]`.

### Pattern 5: Thin RTK slices over core + WS service outside React

```ts
// apps/desktop/src/store/tableSlice.ts — illustrative [RTK/react-redux APIs verified in published types]
const tableSlice = createSlice({
  name: "table",
  initialState: { tableId: null as string | null, events: [] as TableEvent[], seats: [] as Seat[], online: [] as string[] },
  reducers: {
    snapshotLoaded: (s, a: PayloadAction<Snapshot>) => { s.tableId = a.payload.tableId; s.seats = a.payload.seats; s.events = mergeEvents(s.events, a.payload.events); },
    eventsReceived: (s, a: PayloadAction<TableEvent[]>) => { s.events = mergeEvents(s.events, a.payload); },
    seatsUpdated:   (s, a: PayloadAction<Seat[]>) => { s.seats = a.payload; },
    presenceChanged:(s, a: PayloadAction<string[]>) => { s.online = a.payload; },
  },
});
export const useAppSelector = useSelector.withTypes<RootState>();   // react-redux 9.3.1
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
```
The socket service (`services/socket.ts`) owns the `ReconnectingWebSocket`, parses messages with the core schema (defense in depth), and calls `store.dispatch(...)`. It also dispatches connection state (`connecting | open | reconnecting | failed`) for the UI-SPEC "Estados de conexão" banner (30 s → "Não foi possível reconectar"). Set `maxEnqueuedMessages: 0` (commands go over HTTP, not the socket) and leave the backoff defaults.

### Pattern 6: One build, two hosts

- `vite build` → `apps/desktop/dist` is used by **both** `tauri build` (`build.frontendDist: "../dist"`) and the Worker (`assets.directory: "../desktop/dist"`). `SERVER_URL` is absolute in both (web is same-origin, so CORS does not even apply there).
- `wrangler.jsonc` `[official: Workers static assets + DO migrations docs]`:
```jsonc
{
  "name": "<worker-name>",                       // author decision: becomes <name>.<account>.workers.dev
  "main": "src/index.ts",
  "compatibility_date": "<date of first deploy>",
  "assets": { "directory": "../desktop/dist", "binding": "ASSETS", "run_worker_first": ["/api/*"] },
  "durable_objects": { "bindings": [
    { "name": "TABLE_ROOM", "class_name": "TableRoom" },
    { "name": "DIRECTORY",  "class_name": "Directory" } ] },
  "exports": {
    "TableRoom": { "type": "durable-object", "storage": "sqlite" },
    "Directory": { "type": "durable-object", "storage": "sqlite" } },
  "ratelimits": [ { "name": "PUBLIC_LIMITER", "namespace_id": "1001", "simple": { "limit": 30, "period": 60 } } ]
}
```
  - `exports` is the current way to declare DO classes; it cannot be mixed with the legacy `migrations` array, and a Worker deployed with `exports` cannot go back `[official]`. A KV-backed class cannot be converted to SQLite later, so declare `"storage": "sqlite"` from the first deploy.
  - Hash routing means no SPA fallback is needed (`/` serves `index.html`); API lives under `/api/*` only.
  - `public/_headers` sets the web CSP. It is **not** applied to Worker-generated responses `[official]`, which is fine because those are JSON.
- **Invite link (D-20):** `https://<host>/#/entrar/K7M3QX`. Zero server code; old links expire in 7 days anyway when Phase 3 adds a `/j/<code>` landing page with "Abrir no app". The S2 field accepts the pasted link and extracts the code (UI-SPEC).

### Pattern 7: Centralized pt-BR strings with a lint guard

- `src/strings.ts`: one typed object, keys in English, values in pt-BR, interpolation via small functions (`joined: (name: string) => \`${name} entrou na mesa.\``). Numbers via `Intl.NumberFormat('pt-BR')`, dates via `Intl.DateTimeFormat('pt-BR')` (adapt `Work/Utils/js/formatDate.js`, drop the fixed zone).
- Error codes from the server are translated only on the client. Server returns `{ error: "<code>" }`; the client map covers every member of the core `ErrorCode` union (a type-level `Record<ErrorCode, string>` makes a missing translation a compile error).
- ESLint guard without a new plugin, using core rules `[ASSUMED selector syntax; verify in execution]`:
```js
"no-restricted-syntax": ["error",
  { selector: "JSXText[value=/[A-Za-zÀ-ÿ]/]", message: "Texto visível vem de strings.ts" },
  { selector: "JSXAttribute[name.name=/^(aria-label|title|placeholder|alt)$/] > Literal", message: "Use strings.ts" },
  { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: "D-10: texto do usuário nunca vira HTML" },
  { selector: "JSXAttribute[name.name='style']", message: "Sem style inline: use classes/tokens" }]
```
  Scope it to `apps/desktop/src/**/*.tsx` excluding `components/ui/**` (shadcn output).

### Anti-Patterns to Avoid
- **Reading the display name into events:** store `seat_id`; render the seat's current name.
- **`setInterval` in a Durable Object** (blocks hibernation) or the legacy `ws.accept()` API: use alarms (not needed in Phase 1) and `ctx.acceptWebSocket`.
- **Awaiting `Directory` inside a room decision** (interleaving). Decide and write first, then notify.
- **Hiding forbidden actions only in the UI:** the room enforces `can()`; the UI uses the same `can()` only to hide controls.
- **Per-component SPA fetches of the whole table on every event:** the event stream is the update path; the snapshot is only for open/reconnect.
- **Client-side timestamps or ordering:** server `seq` orders; `created_at` comes from the server.
- **Literal strings in JSX** and **`dangerouslySetInnerHTML`** anywhere in app code.
- **Raw palette classes, hex or `style={{}}` in JSX** (UI-SPEC rule; breaks the Phase 5 theme).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| WebSocket reconnect/backoff/timeout | own retry loop | `partysocket/ws` `ReconnectingWebSocket` | Races between `close`, retry timers and a new URL are subtle; the lib exposes `reconnect()`, `retryCount`, async URL provider |
| Input validation / types for the protocol | manual `typeof` checks + duplicated TS types | Zod 4 schemas in core + `z.infer` | D-24; one schema gives runtime check and compile-time type |
| Routing + CORS + error mapping | `if (url.pathname === ...)` chains | Hono (`hono/cors`, `HTTPException`, `onError`) | Preflight handling and header details are easy to get wrong |
| OS credential storage | writing to a file "encrypted" | `keyring` crate (Credential Manager) | ACCS-04; DPAPI-backed by the OS |
| Random ids / tokens / invite codes | `Math.random()` | `crypto.getRandomValues` + rejection sampling (core function with injected RNG) | Unbiased and unpredictable; `Math.random` is guessable |
| Token hashing | custom hash | `crypto.subtle.digest('SHA-256', ...)` | Web Crypto, native in workerd |
| Rate limiting | counters in memory | Workers Rate Limiting binding (`ratelimits`) | Built in; approximate per location is enough here `[official]`. Fallback: counter table in Directory if the binding is unavailable on Free |
| Accessible dialogs, sheets, toggle groups | custom modals | shadcn/Radix (UI-SPEC) | Focus trap, Esc, ARIA |
| Event ordering / dedupe on the client | ad hoc array pushes | `core.mergeEvents` (tested) | One tested function used by every reducer |
| Date/number formatting | string concatenation | `Intl.DateTimeFormat('pt-BR')`, `Intl.NumberFormat('pt-BR')` | "8.000", "15 de dezembro de 2026, 14:32" |

**Key insight:** the code that is easy to get subtly wrong here is distributed-state code (ordering, retries, reconnects, cross-object writes). Keep it in a few tested functions (`mergeEvents`, idempotent room methods, ticket consumption) and let libraries handle the transport.

## Common Pitfalls

### Pitfall 1: Installing TypeScript 7 by accident
**What goes wrong:** `npm i -D typescript` installs `7.0.2` (npm `latest`). `typescript-eslint@8.76.0` declares `typescript >=4.8.4 <6.1.0`, so linting breaks or npm reports a peer conflict.
**How to avoid:** pin `typescript@~6.0.3`. Under TS 6: `strict` defaults to true, `types` defaults to `[]` (list `"vite/client"`, `"node"` where needed), `baseUrl` is deprecated (TS5101) — use `"paths": { "@/*": ["./src/*"] }` without `baseUrl`, despite the shadcn Vite guide `[official: TS 6.0 announcement; ui.shadcn.com/docs/installation/vite]`.
**Warning signs:** `TS5101`, ESLint "unsupported TypeScript version".

### Pitfall 2: Following old docs for the Workers test pool
**What goes wrong:** plans written from CLAUDE.md install `@cloudflare/vitest-pool-workers` (deprecated, stuck at 0.23.0, pinned to wrangler 4.124 and an alpha miniflare) and use `defineWorkersConfig`/`SELF`.
**How to avoid:** `@cloudflare/vitest-plugin` with `cloudflareTest({ wrangler: { configPath: "./wrangler.jsonc" } })` in `plugins`; `env` and `exports` (replaces `SELF`) from `cloudflare:workers`; `runInDurableObject`, `evictDurableObject`, `reset` from `cloudflare:test`; tsconfig `types: ["@cloudflare/vitest-plugin/types"]` and include the `wrangler types` output `[official: write-your-first-test, test-apis]`.

### Pitfall 3: Interleaving inside a Durable Object
**What goes wrong:** a join checks "6 players?", then `await`s the Directory, then inserts. Two joins interleave and the table ends with 7 players.
**How to avoid:** do the check and the insert in one synchronous block (`transactionSync`), and call other objects only after. Write a test that fires two joins for the 6th seat concurrently.

### Pitfall 4: CSP nonce silently disables `'unsafe-inline'` for styles in Tauri
**What goes wrong:** Tauri injects nonces/hashes into the CSP at build time ("styles and external scripts are referenced using a cryptographic nonce" `[official: v2.tauri.app/security/csp]`). Per the CSP spec, once a nonce is present in `style-src`, `'unsafe-inline'` is ignored. Libraries that inject a `<style>` element at runtime are then blocked. Radix Dialog's scroll lock (`react-remove-scroll`) is the likely case `[ASSUMED]`; React's own `element.style` changes are CSSOM and not affected.
**How to avoid:** set `"dangerousDisableAssetCspModification": ["style-src"]` ("a list of strings indicates the CSP directives that Tauri cannot inject" `[official: config reference]`) and `style-src 'self' 'unsafe-inline'`. Keep script injection protection. Verify in the installed build: open a Dialog, check the devtools console for CSP violations.

### Pitfall 5: Zod JIT probe triggers CSP violation reports
**What goes wrong:** Zod 4 probes `new Function` to enable its JIT. Under a CSP without `'unsafe-eval'` (Tauri and web), the probe is caught but still reported as `securitypolicyviolation` (comment in zod 4.6.7 `util.js` `[published-types]`). In workerd, `new Function` is disallowed too.
**How to avoid:** call `z.config({ jitless: true })` once in `packages/core/src/index.ts`.

### Pitfall 6: Invite code alphabet and normalization drift
**What goes wrong:** client accepts "k7m 3qx" but server rejects it, or an ambiguous letter slips in.
**How to avoid:** the alphabet lives once in core: D-17 removes `0/O, 1/I/L`, which leaves `23456789` + `ABCDEFGHJKMNPQRSTUVWXYZ` = 31 symbols `[derived from CONTEXT.md:47 "alfabeto sem caracteres ambíguos (sem 0/O, 1/I/L)"]`. `normalizeInviteCode` uppercases and removes spaces and hyphens; the server normalizes again. 31^6 ≈ 887 million codes; with rate limiting on preview/join, guessing is impractical. Generation uses rejection sampling (256 is not a multiple of 31).

### Pitfall 7: Public preview endpoint becomes an oracle
**What goes wrong:** `GET /api/invites/:code/preview` is unauthenticated by design (UI-SPEC shows the preview before the name). Without limits, it allows code enumeration and leaks the GM's name and table name.
**How to avoid:** rate-limit by `cf-connecting-ip` (Rate Limiting binding; `period` must be 10 or 60 `[official]`). Return only `{ tableName, gmName, status }`, never seat lists or ids. Availability of the binding on the Free plan is not stated in the docs `[ASSUMED available]`; fallback is a per-IP counter in the Directory.

### Pitfall 8: "Works in dev, fails in the installed app"
**What goes wrong:** the dev origin is `http://localhost:5173`; the installed app's origin is `http://tauri.localhost` (`useHttpsScheme` default false `[official]`). CORS allowlist, CSP `connect-src` and anything secure-context-dependent behave differently.
**How to avoid:** CORS allowlist = `http://tauri.localhost`, `http://localhost:5173` (dev). Hono `cors({ origin: [...], allowHeaders: ['Authorization', 'Content-Type'], allowMethods: [...] })` `[official: hono cors docs]`. Tauri `app.security.csp.connect-src` = `'self' ipc: http://ipc.localhost https://<host> wss://<host>`; `devCsp` adds `http://localhost:8787 ws://localhost:8787`. Build and install the production NSIS early (Wave 1 or 2) and connect to the deployed Worker. `crypto.randomUUID()` and `navigator.clipboard` need a secure context; `http://*.localhost` should qualify `[ASSUMED]`. To avoid depending on it, generate `clientCmdId` with `crypto.getRandomValues` in core, and keep the UI-SPEC copy fallback ("Selecione o texto e use Ctrl+C").

### Pitfall 9: The server address is not really in one place (D-21)
**What goes wrong:** `SERVER_URL` lives in `src/config.ts`, but the CSP in `tauri.conf.json` (JSON, cannot import TS) and the CORS allowlist also contain hosts. A rename updates one and not the others.
**How to avoid:** one TS constant is the source; add a unit test that reads `tauri.conf.json` and asserts its `connect-src` contains `new URL(SERVER_URL).host` for both `https:` and `wss:`. Do not use `.env` files for it (the author's rule forbids Claude from reading/editing `.env`).

### Pitfall 10: Counting characters differently on client and server
**What goes wrong:** `"😀".length === 2` in JS; Zod `.max()` counts UTF-16 units; the UI shows one number and the server rejects at another; `\r\n` from paste counts twice.
**How to avoid:** `core.countChars(text)` = code points (`Array.from(normalized).length`) after `normalizeText` (`\r\n` → `\n`, trim ends). Schema: `.refine(t => countChars(t) > 0 && countChars(t) <= MAX_MESSAGE_CHARS)`. The composer counter calls the same function (UI-SPEC "Contador"). Display names: max 32; table names: max 60 (UI-SPEC); strip control characters.

### Pitfall 11: Presence that never goes offline
**What goes wrong:** a laptop sleeps; no Close frame arrives; the friend shows "online" for a long time.
**How to avoid:** client ping every ~25 s via the auto-response; on presence computation, drop sockets whose `getWebSocketAutoResponseTimestamp` is older than ~60 s. Client side: no `pong` within ~10 s → `ws.reconnect()`.

### Pitfall 12: English text leaking into the UI
**What goes wrong:** server error messages, Tauri window title, NSIS installer pages, `<html lang="en">` from the Vite template, browser-native validation bubbles (`required`) in the OS language.
**How to avoid:** server sends codes only; `lang="pt-BR"`; window `title` and `productName` "Mesa de RPG"; validate in JS (no `required` attribute bubbles); NSIS `bundle.windows.nsis.languages: ["PortugueseBR"]` (`languages` defaults to `["English"]`; the value name follows NSIS language files `[official config reference; exact name ASSUMED]`). Remove Vite template text (`vite.svg`, "Vite + React").

### Pitfall 13: Building MSI and NSIS on the first `tauri build`
**What goes wrong:** the default bundle targets build MSI too; first builds download WiX and NSIS tooling (slow, network, new executables under AV scrutiny).
**How to avoid:** `bundle.targets: ["nsis"]`, `bundle.windows.nsis.installMode: "currentUser"` (the default `[official]`). Set a final `identifier` before the first build: the default `com.tauri.dev` "is rejected by `tauri build`" `[official]`, and the identifier also names the keyring service and the WebView2 data folder.

### Pitfall 14: Hono v5 behavior changes
`c.req.json()` returns `unknown` in v5 (good: forces Zod), `c.json(undefined)` throws, Hono is ESM-only, Node ≥ 22.12, and `moduleResolution` must be `bundler`/`node16`/`nodenext` `[official: MIGRATION.md]`. Write handlers as `const body = schema.parse(await c.req.json())`.

## Code Examples

### Tauri keyring commands (Rust)
```rust
// apps/desktop/src-tauri/src/lib.rs — keyring 4.2.0 v1 API [official: docs.rs/keyring/4.2.0/keyring/v1]
use keyring::v1::{Entry, Error};

const SERVICE: &str = "<bundle identifier>"; // [ASSUMED] author decides the identifier

#[tauri::command]
fn token_get(account: String) -> Result<Option<String>, String> {
    let entry = Entry::new(SERVICE, &account).map_err(|e| e.to_string())?;
    match entry.get_password() {
        Ok(token) => Ok(Some(token)),
        Err(Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn token_set(account: String, token: String) -> Result<(), String> {
    Entry::new(SERVICE, &account).and_then(|e| e.set_password(&token)).map_err(|e| e.to_string())
}

#[tauri::command]
fn token_clear(account: String) -> Result<(), String> {
    match Entry::new(SERVICE, &account).and_then(|e| e.delete_credential()) {
        Ok(()) | Err(Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}
// Builder: .invoke_handler(tauri::generate_handler![token_get, token_set, token_clear])
```
```ts
// apps/desktop/src/platform/tauri.ts
import { invoke } from "@tauri-apps/api/core";     // invoke<T>(cmd, args?) [published-types]
const account = `device-token@${new URL(SERVER_URL).host}`;
export const tauriTokenStore = {
  get: () => invoke<string | null>("token_get", { account }),
  set: (token: string) => invoke<void>("token_set", { account, token }),
  clear: () => invoke<void>("token_clear", { account }),
};
```

### Reconnecting socket with a fresh ticket per attempt
```ts
// apps/desktop/src/services/socket.ts [partysocket 1.3.0 types: default export ReconnectingWebSocket from "partysocket/ws"]
import ReconnectingWebSocket from "partysocket/ws";
export function connectTable(tableId: string) {
  const ws = new ReconnectingWebSocket(
    async () => `${WS_URL}/api/tables/${tableId}/ws?t=${await api.wsTicket(tableId)}`,
    undefined,
    { maxEnqueuedMessages: 0 },
  );
  ws.addEventListener("open", () => { store.dispatch(connectionChanged("open")); void loadSnapshot(tableId); });
  ws.addEventListener("message", (e) => routeServerMessage(serverMessageSchema.parse(JSON.parse(e.data))));
  ws.addEventListener("close", () => store.dispatch(connectionChanged("reconnecting")));
  return ws;
}
```

### Worker test with the new plugin
```ts
// apps/server/vitest.config.ts [official: developers.cloudflare.com/workers/testing/vitest-integration/write-your-first-test]
import { defineConfig } from "vitest/config";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
export default defineConfig({ plugins: [cloudflareTest({ wrangler: { configPath: "./wrangler.jsonc" } })] });

// apps/server/test/join.test.ts
import { env, exports } from "cloudflare:workers";      // exports replaces SELF [official: test-apis]
import { runInDurableObject } from "cloudflare:test";
it("rejects the 7th player", async () => { /* create device+table via exports.default.fetch, join x7, expect table_full */ });
```

### Vite config for Tauri + Tailwind + alias
```ts
// apps/desktop/vite.config.ts [official: v2.tauri.app/start/frontend/vite; ui.shadcn.com Vite install]
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";
const host = process.env.TAURI_DEV_HOST;
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  clearScreen: false,
  server: { port: 5173, strictPort: true, host: host || false, watch: { ignored: ["**/src-tauri/**"] } },
  envPrefix: ["VITE_", "TAURI_ENV_"],
  build: { target: process.env.TAURI_ENV_PLATFORM == "windows" ? "chrome105" : "safari13",
           minify: !process.env.TAURI_ENV_DEBUG, sourcemap: !!process.env.TAURI_ENV_DEBUG },
});
```
Note: the web version uses the same build; `chrome105` is the build target only when Tauri sets `TAURI_ENV_PLATFORM`. For the web build (no Tauri env), Vite's default browser target applies. Both builds produce `dist/`; build once per deploy target or accept the default target for both.

### Router
```tsx
// apps/desktop/src/routes/router.tsx [published-types: createHashRouter, RouterProvider in react-router 8.5.4]
import { createHashRouter } from "react-router";
import { RouterProvider } from "react-router/dom";    // v8 guidance for DOM apps [official: upgrading/v7.md]
export const router = createHashRouter([
  { path: "/", Component: StartGate },               // decides S1 / S4 / last table (UI-SPEC flow)
  { path: "/entrar", Component: JoinScreen }, { path: "/entrar/:code", Component: JoinScreen },
  { path: "/criar", Component: CreateScreen }, { path: "/mesas", Component: TablesScreen },
  { path: "/mesa/:tableId", Component: TableScreen },
]);
```
(Route paths are the UI-SPEC's "rota sugerida" values: `#/entrar`, `#/entrar/:code`, `#/criar`, `#/mesas`, `#/mesa/:tableId` `[VERIFIED: 01-UI-SPEC.md:160-168]`.)

### In-repo discrete values to use verbatim
- Message types `action` and `speech` `[VERIFIED: 01-CONTEXT.md:34 "Ação e fala da personagem são **dois tipos de mensagem** (`action` e `speech`)"]`; narration type `narration` `[VERIFIED: 01-UI-SPEC.md:311 "| `narration` (mestre, D-09) |"]`.
- Limit `8.000` characters, counter from 80% `[VERIFIED: 01-CONTEXT.md:38 "Limite de **8.000 caracteres por mensagem**"]`; thresholds 6.400 / 7.600 `[VERIFIED: 01-UI-SPEC.md:354-358]`.
- Seat limits `[VERIFIED: 01-CONTEXT.md:54 "Até **6 jogadores + 1 mestre** por mesa, numa constante única no `core`"]`; seat shape `[VERIFIED: ROADMAP.md:13 "**GM is a seat** (`role: gm`, `kind: human | ai`)"]`.
- Invite: `[VERIFIED: 01-CONTEXT.md:47 "**6 caracteres em dois grupos de 3** (ex.: `K7M-3QX`), alfabeto sem caracteres ambíguos (sem 0/O, 1/I/L)"]`, `[VERIFIED: 01-CONTEXT.md:48 "Validade padrão de **7 dias**"]`.
- Error codes the client must translate `[VERIFIED: 01-UI-SPEC.md:431 "(`invite_expired`, `invite_revoked`, `table_full`, `invite_not_found`...)"]`. Other codes (`forbidden`, `not_member`, `rate_limited`, `invalid_input`, `table_not_found`) are `[ASSUMED]` names for the planner to fix in `core/errors.ts`.
- System feed events: "{nome} entrou na mesa." and "{nome} criou a mesa." `[VERIFIED: 01-UI-SPEC.md:314]`; event type names `member.joined` (from `.planning/research/ARCHITECTURE.md:136`) and `table.created` `[ASSUMED]`.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `@cloudflare/vitest-pool-workers` + `defineWorkersConfig`, `SELF` | `@cloudflare/vitest-plugin` + `cloudflareTest()`, `exports` from `cloudflare:workers` | Package created 2026-08-20; old one deprecated | Vitest 5 allowed; CLAUDE.md row outdated |
| `wrangler` `migrations: [{ new_sqlite_classes }]` | top-level `exports: { Class: { type: "durable-object", storage: "sqlite" } }` | current docs | Cannot mix the two; pick `exports` for a new project |
| `react-router-dom` | `react-router` (+ `react-router/dom`) | v8 | Single package |
| TypeScript 5.x defaults | TS 6.0: `strict` true, `types: []`, `baseUrl` deprecated; TS 7 native compiler is npm `latest` | 6.0: 2026-03-23 | Pin 6.0.x for typescript-eslint |
| Hono v4 (CJS + ESM, `hono/cloudflare-pages`) | Hono v5 (ESM only, adapters in `@hono/*`, Pages adapter removed) | 5.0.0: 2026-12-08 | Small API changes; Workers static assets recommended |
| tauri-action `@v0` (CLAUDE.md) | `tauri-apps/tauri-action@v1` in current docs | — | Only matters for Phase 3 releases; Phase 1 CI can call `npm run tauri build` + `actions/upload-artifact` directly |

**Deprecated/outdated:**
- `@cloudflare/vitest-pool-workers`: renamed, no future updates.
- `react-router-dom`: removed in v8.
- `baseUrl` in tsconfig: deprecated in TS 6, removed in 7.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Radix Dialog's scroll lock injects a runtime `<style>` that a nonce-bearing `style-src` blocks | Pitfall 4 | Low: the fix (`dangerousDisableAssetCspModification: ["style-src"]`) is harmless either way; verify in the installed build |
| A2 | `http://tauri.localhost` is a secure context in WebView2 (clipboard, `randomUUID`) | Pitfall 8 | Medium: copy buttons could fail; mitigated by the UI-SPEC fallback and by using `getRandomValues` |
| A3 | Workers Rate Limiting binding is available on the Free plan | Pitfall 7, Don't Hand-Roll | Low: fallback is a Directory counter |
| A4 | NSIS language name is `PortugueseBR` and Tauri ships its own strings for it | Pitfall 12 | Low: the build fails visibly; fallback `customLanguageFiles` or English installer for the author-only Phase 1 build |
| A5 | ESLint `no-restricted-syntax` selectors as written catch literal JSX text/attributes | Pattern 7 | Low: adjust selectors during execution |
| A6 | VS Build Tools **2019** (16.11) found on the machine is enough for Tauri 2.13 / WebView2 linking | Environment | Medium: a `tauri build` smoke test early reveals it; fix is installing current Build Tools (author action) |
| A7 | Event type name `table.created` and extra error code names | Code Examples | Low: planner fixes names in core |
| A8 | Opening a WebSocket in `@cloudflare/vitest-plugin` tests via `exports.default.fetch` with `Upgrade: websocket` and `response.webSocket.accept()` works for room broadcast tests | Validation | Medium: fallback is testing broadcast logic through `runInDurableObject` + a pure presence function, and covering live fan-out in the two-machine UAT |
| A9 | Workers.dev account subdomain already exists (author uses Cloudflare Pages today) | Environment | Low: one-time dashboard step |

## Open Questions (RESOLVED)

### Author decisions (product/stack; do not resolve in planning)

1. **App identity: bundle identifier and product name.** Needed before the first `tauri build`. It names the keyring service, the WebView2 data folder (localStorage) and, from Phase 3, the installed app that friends keep. Changing it later orphans tokens and local data.
   - Option A: `com.bea.mesaderpg` + "Mesa de RPG" (matches the provisional `app.name` in the UI-SPEC). Pro: done now, consistent with the UI. Con: if the app gets a real name later, the identifier stays old (invisible to users, so mostly harmless).
   - Option B: pick the final app name now (e.g. something distinctive for the portfolio) and use it in both. Pro: no mismatch forever. Con: a naming decision today.
   - Option C: neutral identifier unrelated to the name (`dev.bea.rpgproject`) + provisional product name. Pro: product name can change freely (only the identifier must stay). Con: none real.
   - **Recommendation:** C. The identifier is permanent and invisible; the visible name stays changeable.
   - **RESOLVED: D-26** (identifier `dev.bea.rpgproject`, product name "Mesa de RPG"); applied in plan 01-03 Task 1 (`tauri.conf.json`, keyring service).
2. **Worker name (the public URL `https://<name>.<account>.workers.dev`).** It goes into invite links, the CSP and the installed build (D-21). Recommendation: short, lowercase, matches the identifier (e.g. `rpgmesa`).
   - **RESOLVED: D-26** (Worker `rpgmesa`, URL `https://rpgmesa.<conta>.workers.dev`); applied in plan 01-01 Task 2 (`wrangler.jsonc`) and plan 01-02 Task 1 (`PRODUCTION_SERVER_URL`, single config point per D-21; subdomain asked in plan 01-01 Task 1).
3. **GitHub repository: public or private** (no remote exists yet; creating it and pushing need approval).
   - Public: unlimited free Actions minutes for the Windows build, portfolio-visible, and Phase 3's updater URL works without a proxy. Con: code is public (no secrets in it anyway).
   - Private: code hidden; Windows runners consume 2x minutes from the free quota; Phase 3 needs another host for `latest.json`.
   - **Recommendation:** public.
   - **RESOLVED: D-27** (public repository; creating it and the first push are author actions in plan 01-03 Task 3).
4. **Dependency approval (single gate).** Approve the table in "Single approval table", and choose newest pins vs. "cooldown" pins (Package Legitimacy Audit). This also confirms two version choices that differ from CLAUDE.md: **Vitest 5.1.2** (instead of 4.1) and **Hono 5.0.3** (fresh major; 4.13.27 is the fallback).
   - **RESOLVED: D-29** (cooldown pins, Vitest 5 with `@cloudflare/vitest-plugin`, Hono 5, TypeScript `~6.0.3`); the single approval gate is plan 01-01 Task 1 (checkpoint:decision, blocking-human).
5. **Deploy method for Phase 1.** Option A: manual `npm run deploy` from the author's machine after `wrangler login` (browser OAuth, one time). Option B: CI deploy with a `CLOUDFLARE_API_TOKEN` repo secret. **Recommendation:** A now (fewer secrets, the author sees each deploy); B later if releases get frequent.
   - **RESOLVED: D-28** (manual `wrangler login` + `npm run deploy` by the author; no Cloudflare token in CI); plan 01-03 Tasks 2-3 and plan 01-11 Task 2.

### Planner can resolve (recommendations given)

6. **Device token: opaque vs JWT.** Recommendation: opaque token + SHA-256 in `Directory` (no new dependency, no Worker secret, trivial revocation). Only reconsider if `Directory` latency ever shows up (it will not at 2-7 users).
   - **RESOLVED: plan 01-01 Task 2** (opaque 32-byte token, SHA-256 hash in `Directory.devices.token_hash`, Bearer header; no `jose`).
7. **Ticket storage for WS auth.** Recommendation: SQL table `ws_tickets` in the room (survives hibernation; memory would not), 60 s TTL, delete on use and opportunistically on each issue.
   - **RESOLVED: plan 01-06 Task 1** (SQL table `ws_tickets` in TableRoom, 60 s TTL, single use).
8. **Schema migrations inside DOs.** Recommendation: a `_meta(key, value)` row with `schema_version`, plus an ordered array of SQL migrations run in the constructor under `blockConcurrencyWhile`. Do not rely on `PRAGMA user_version` `[ASSUMED: some PRAGMAs are restricted in DO SQLite]`.
   - **RESOLVED: plan 01-01 Task 2** (`_meta.schema_version` + ordered migrations run under `blockConcurrencyWhile`; no `PRAGMA user_version`).
9. **Test strategy for live fan-out in workerd** (A8). Try the WebSocket-in-test approach in the first server plan; if it fails, fall back as described.
   - **RESOLVED: plan 01-06 Task 1** (tries WebSocket-in-test first; the documented fallback is recorded in `01-06-SUMMARY.md` and reused by plans 01-08 and 01-10).
10. **Rate limits.** Recommendation: `PUBLIC_LIMITER` 30/60 s per IP for preview, join and device creation; a looser per-device limit (e.g. 60/60 s) for `messages`.
   - **RESOLVED: plan 01-04 Task 2** (`PUBLIC_LIMITER` 30/60 s per IP for preview, join and device creation) **and plan 01-06 Task 2** (`MESSAGE_LIMITER` 60/60 s per device for messages).

## Environment Availability

Probed on the author's machine 2026-12-15 (no installs performed).

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | everything JS | ✓ | 26.15.0 | — (meets Vite ^20.19/≥22.12, wrangler ≥22.19, jsdom ≥26, RR8 ≥22.22) |
| npm | workspaces | ✓ | 11.21.3 | — |
| Rust (MSVC toolchain) | Tauri | ✓ | rustc 1.99.1, `stable-x86_64-pc-windows-msvc` | — (≥1.94 needed only by Phase 3+ plugins) |
| MSVC Build Tools | Rust linking | ✓ (older) | VS Build Tools 2019 16.11 | Install current Build Tools if `tauri build` fails (A6, author action) |
| `link.exe` on PATH | — | ⚠ | `C:\Program Files\Git\usr\bin\link.exe` (Git's, not MSVC's) | Rust locates MSVC's linker itself; if a "link: extra operand" error appears, this shadowing is the cause |
| WebView2 Runtime | Tauri | ✓ | 159.0.4402.55 | — |
| GitHub CLI | repo creation, CI | ✓ | gh 2.106.1 | — |
| Git | — | ✓ | 2.56.1 | — |
| Git remote | CI, push | ✗ | — | Author creates the repo (Open Question 3) |
| wrangler / Cloudflare login | deploy, `wrangler dev` | ✗ (not installed, not logged in) | — | Installed as a dev dependency after approval; `wrangler login` is an author action (browser OAuth with a localhost callback) |
| Cloudflare account + workers.dev subdomain | deploy | assumed ✓ (author already deploys to Cloudflare Pages) | — | One-time dashboard step (A9) |

**Missing dependencies with no fallback:** none that block planning. The GitHub remote and the Cloudflare login are author actions that the planner must schedule as `checkpoint:human-action` before CI and deploy tasks.

**Kaspersky / Windows warnings (author's machine) — what will look suspicious and how to test around it:**

| Moment | New executable / behavior | Likely reaction | How to handle |
|--------|---------------------------|-----------------|---------------|
| `npm install` | `workerd.exe`, `esbuild.exe`, Rolldown/oxide/Tauri CLI native binaries; postinstall scripts of `workerd` and `esbuild` | Usually silent; heuristic scan possible | Warn the author before the install task; if install hangs, check Kaspersky's quarantine first |
| `wrangler dev` / server tests | `workerd.exe` listening on `127.0.0.1:8787` (tests spawn workerd too) | Possible network-activity prompt | Allow `workerd.exe` in Kaspersky (or add the repo's `node_modules` to trusted apps); localhost-only listener |
| `wrangler login` | Browser OAuth with a temporary localhost callback server | Possible prompt | Allow once |
| `tauri dev` / `cargo build` | New unsigned `<app>.exe` under `src-tauri/target/` that opens HTTPS/WSS to `workers.dev` | Kaspersky may block network or ask on each rebuild (new hash each build) | Add `S:\Documentos\Code\RPGProject\apps\desktop\src-tauri\target\` as a trusted/excluded folder for development; do not disable the AV |
| First `tauri build` | Downloads NSIS tooling; produces an unsigned `*-setup.exe` | Installer flagged or SmartScreen "Windows protected your PC" when downloaded from GitHub (Mark-of-the-Web) | Expected. Click "Mais informações" → "Executar assim mesmo". Record exactly what Kaspersky/SmartScreen did: it feeds the Phase 3 install guide |
| Installed app | Per-user install (`currentUser`), connects to the deployed Worker | Possible "untrusted application" network restriction | If the app shows "Conectando…" forever, check Kaspersky's application control for the installed exe before debugging code |

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 5.1.2 (root, `test.projects`), `@cloudflare/vitest-plugin` 1.11.3 for `apps/server`, jsdom 31.3.0 + Testing Library for `apps/desktop` |
| Config file | none yet — Wave 0 creates `vitest.config.ts` (root), `packages/core/vitest.config.ts`, `apps/server/vitest.config.ts`, `apps/desktop/vitest.config.ts` |
| Quick run command | `npx vitest run --project core` (pure, < 5 s) |
| Full suite command | `npm run typecheck && npm run lint && npx vitest run` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| ACCS-02 | Code alphabet, normalize (case, spaces, hyphen, pasted link), format `XXX-XXX`, unbiased generator (seeded RNG) | unit (core) | `npx vitest run --project core invite` | ❌ Wave 0 |
| ACCS-02 | `inviteStatus` → ok / expired (now > expires_at) / revoked / full (6 players) | unit (core) | `npx vitest run --project core invite` | ❌ Wave 0 |
| ACCS-02 | GM creates, regenerates (old code stops working), revokes; non-GM cannot; preview returns only `{tableName, gmName, status}`; join with expired/revoked/unknown code returns the right error code | integration (workerd) | `npx vitest run --project server invites` | ❌ Wave 0 |
| ACCS-03 | `POST /api/devices` with name only creates a device; join adds a `player` seat and one `member.joined` event; rejoin is idempotent (no second event, D-16); 7th player rejected `table_full`, including two concurrent joins for the last seat | integration | `npx vitest run --project server join` | ❌ Wave 0 |
| ACCS-04 | Token persists across app restarts in Credential Manager; browser token persists across reloads | unit (browser adapter, jsdom) + **manual** (installed app: close/reopen, same seat; `cmdkey /list` shows the entry) | `npx vitest run --project desktop platform` | ❌ Wave 0 |
| ACCS-07 | Presence set from sockets; connect/close updates; stale ping drops; presence never written to `events` | unit (core presence fn) + integration (WS in workerd, A8) | `npx vitest run --project server presence` | ❌ Wave 0 |
| FEED-01 | GM can post `narration`; player cannot (`forbidden`) | unit (`can`) + integration | `npx vitest run --project core seats` / `--project server messages` | ❌ Wave 0 |
| FEED-02 | Player can post `action`/`speech`; GM cannot post them (D-09); 8,001 chars rejected, 8,000 accepted; whitespace-only rejected; same `clientCmdId` returns the same event | unit + integration | `npx vitest run --project server messages` | ❌ Wave 0 |
| FEED-07 | Event broadcast to all sockets of the table after insert; client `mergeEvents` dedupes HTTP echo + WS copy; feed renders user text as text (`<script>` shows literally), keeps line breaks | integration + component (jsdom) | `npx vitest run --project desktop feed` | ❌ Wave 0 |
| FEED-07 | Composer: Enter sends, Shift+Enter new line, IME composition does not send; counter hidden < 6.400, shown 6.400–8.000, error > 8.000 with `aria-invalid` | component | `npx vitest run --project desktop composer` | ❌ Wave 0 |
| PLAT-03 | Same `dist/` served by the Worker; `GET /` returns the SPA; `/api/*` reaches Hono; CORS preflight from `http://tauri.localhost` allowed, from other origins refused | integration + **manual** (deployed URL in a browser) | `npx vitest run --project server cors` | ❌ Wave 0 |
| PLAT-06 | Every `ErrorCode` has a pt-BR string (type-level + test); no literal JSX text (ESLint); `lang="pt-BR"`; `tauri.conf.json` CSP contains the `SERVER_URL` host | unit + lint | `npx vitest run --project desktop strings && npm run lint` | ❌ Wave 0 |
| All | Two computers: installed production build (author) + web version (another machine), deployed Worker; a beginner joins by code via the web, without help, and sends the first action; messages appear live both ways; online list correct | **manual UAT** (ROADMAP success criteria 4 and 5) | — | — |

**Manual-only, with justification:** keyring persistence across real restarts and the installed-build origin/CSP behavior cannot run in Vitest (needs the real WebView2 + Credential Manager); the beginner test is a human-observation criterion by definition; Kaspersky/SmartScreen behavior only exists on real machines.

### Sampling Rate
- **Per task commit:** `npx vitest run --project <workspace touched>`.
- **Per wave merge:** full suite + `npm run typecheck` + `npm run lint`.
- **Phase gate:** full suite green, CI green (including the Windows NSIS artifact), deployed Worker smoke-tested, then the two-computer UAT before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] Root `package.json` with workspaces, `tsconfig.base.json` (TS 6, explicit `types`), root `vitest.config.ts` with `test.projects`, `eslint.config.js`.
- [ ] `packages/core/vitest.config.ts` (node environment) and first test file.
- [ ] `apps/server/vitest.config.ts` with `cloudflareTest()`, `apps/server/test/tsconfig.json` with `"@cloudflare/vitest-plugin/types"` and the `wrangler types` output.
- [ ] `apps/desktop/vitest.config.ts` (jsdom, setup file importing `@testing-library/jest-dom/vitest` `[ASSUMED entry path]`).
- [ ] CI workflow running lint, typecheck and tests on `ubuntu-latest`, and `tauri build` on `windows-latest` with `actions/upload-artifact`.

## Security Domain

`security_enforcement: true`, ASVS level 1 (`.planning/config.json`).

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Device token: 256-bit random (`crypto.getRandomValues`), stored only as SHA-256 on the server, sent as Bearer header; no passwords by design (ACCS-03) |
| V3 Session Management | yes | Long-lived device token (no expiry in v1, revocable by row delete); WS sessions bound by single-use 60 s tickets |
| V4 Access Control | yes | Every room method resolves the seat from the authenticated device (never from a client-sent seat id) and checks `core.can(seat, action)`; non-members get `not_member`; table ids are random UUIDs but are never treated as secrets |
| V5 Validation, Sanitization, Encoding | yes | Zod schemas in core on every HTTP body and every WS message parsed by the client; length limits (8,000 / 32 / 60); output encoding by React text nodes only (D-10) |
| V6 Cryptography | yes | Web Crypto only (`getRandomValues`, `subtle.digest`); no custom crypto |
| V7 Error Handling / Logging | yes | Server returns error codes only, no stack traces; never log tokens or ticket values |
| V8 Data Protection | yes | Token in Windows Credential Manager (app); `localStorage` on web (documented risk, mitigated by CSP and no HTML rendering) |
| V9 Communications | yes | HTTPS/WSS only to `workers.dev`; no plaintext endpoints |
| V13 API | yes | CORS allowlist (`http://tauri.localhost`, dev origin), rate limiting on public/expensive endpoints, `run_worker_first` only for `/api/*` |
| V14 Configuration | yes | Tauri CSP set (not `null`), only `core:default` capability, no `fs`/`shell`/remote capabilities; web CSP via `_headers`; Tauri ≥ 2.11.1 |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Stored XSS through narration/action text | Tampering / Elevation | React text rendering only, ESLint ban on `dangerouslySetInnerHTML`, CSP without `unsafe-eval`/remote scripts, no Markdown/linkify (D-10) |
| Invite code enumeration through preview/join | Information disclosure | 31^6 space, per-IP rate limit, preview returns minimal fields |
| IDOR: reading or posting to a table you are not in | Elevation | Membership check inside the room on every call, from the authenticated device id |
| Forged role (player posts narration) | Elevation | `can()` enforced server-side; client-side `can()` only hides controls |
| WS ticket replay / token in URL logs | Spoofing | Single-use, 60 s tickets; the long-lived token never goes in a URL |
| Duplicate posts on retry | Tampering (integrity) | `UNIQUE(seat_id, client_cmd_id)` semantics in the room |
| Message flood burning the free quota | Denial of service | Per-device rate limit on `messages`; 8,000-char cap; incoming WS messages are only pings (auto-response, no DO wake) |
| SQL injection | Tampering | `?` bindings only in `sql.exec` |
| Over-broad Tauri capabilities / IPC from remote content | Elevation | No remote URLs loaded, minimal capability, only three narrow keyring commands |
| Dev token used against production | Spoofing / confusion | Keyring/localStorage key includes the server host |

## Sources

### Primary (official docs and published artifacts, fetched 2026-12-15)
- npm registry metadata (`npm view <pkg> version peerDependencies dependencies dist-tags engines scripts time`) for every npm package in the approval table; crates.io API for `tauri`, `tauri-build`, `keyring`, `serde`, `serde_json`, `tauri-plugin-single-instance`, `tauri-plugin-opener`.
- npm deprecation notice: `@cloudflare/vitest-pool-workers` "has been renamed to @cloudflare/vitest-plugin".
- https://developers.cloudflare.com/workers/testing/vitest-integration/write-your-first-test/ and /test-apis/ — `cloudflareTest()`, Vitest `^4.1.0 || ^5.0.0`, `cloudflare:test` / `cloudflare:workers` exports.
- https://developers.cloudflare.com/durable-objects/best-practices/websockets/ — Hibernation API, constructor re-run, 16,384-byte attachments, timers prevent hibernation, close handling.
- https://developers.cloudflare.com/durable-objects/api/state/ — `acceptWebSocket`, `getWebSockets`, auto-response, limits.
- https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/ — `sql.exec`, cursor, `transactionSync`, no `BEGIN TRANSACTION`.
- https://developers.cloudflare.com/durable-objects/reference/durable-objects-migrations/ — `exports` declaration, no mixing with `migrations`, no KV→SQLite conversion.
- https://developers.cloudflare.com/durable-objects/best-practices/create-durable-object-stubs-and-send-requests/ — `getByName`, RPC, error propagation.
- https://developers.cloudflare.com/workers/static-assets/ , /billing-and-limitations/ , /headers/ — assets config, free unlimited asset requests, `_headers` scope.
- https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ — `ratelimits` config, period 10/60, approximate counts.
- https://raw.githubusercontent.com/honojs/hono/HEAD/docs/MIGRATION.md — v4→v5 breaking changes; https://hono.dev/docs/middleware/builtin/cors — CORS options.
- https://reactrouter.com/api/data-routers/createHashRouter ; https://app.unpkg.com/react-router@8.5.4/files/docs/upgrading/v7.md ; unpkg `react-router@8.5.4/dist/development/index.d.ts` (exports).
- https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/ — TS 6 defaults and deprecations.
- https://v2.tauri.app/start/frontend/vite/ ; https://v2.tauri.app/security/csp/ ; https://v2.tauri.app/reference/config/ (useHttpsScheme, csp/devCsp, dangerousDisableAssetCspModification, NSIS installMode/languages, identifier) ; https://v2.tauri.app/distribute/pipelines/github/ (tauri-action@v1).
- https://docs.rs/keyring/4.2.0/keyring/ (+ `v1`, `v1::Entry`, `v1::Error`, crate features).
- https://ui.shadcn.com/docs/installation/vite.
- Published types/READMEs on unpkg: `partysocket@1.3.0` (`ws.d.ts`, `index.d.ts`, README), `@tauri-apps/api@2.13.0/core.d.ts`, `react-redux@9.3.1`, `zod@4.6.7` (`v4/core/core.d.ts`, `util.js`), `eslint-plugin-react-hooks@7.1.1` README, `eslint-plugin-react-refresh@0.5.8` README.

### Secondary
- Web search results pointing to the Tauri capabilities page for "app commands are allowed for all windows by default" (https://v2.tauri.app/security/capabilities/).
- Web search on TS 6 deprecations (LogRocket migration guide, TypeScript PR #62389) cross-checked with the official announcement.

### Project sources
- `.planning/phases/01-mesa-ao-vivo/01-CONTEXT.md`, `01-UI-SPEC.md`; `.planning/ROADMAP.md`, `REQUIREMENTS.md`, `STATE.md`, `PROJECT.md`; `.planning/research/ARCHITECTURE.md`, `PITFALLS.md`, `SUMMARY.md`; `.claude/CLAUDE.md`.
- Vault: `Work/Codigo/Estado no React para app de eventos via WebSocket - Redux Toolkit vs Zustand.md` (RTK + socket dispatch pattern, followed here), `Work/Utils/js/formatDate.js`.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH for versions/peers (registry reads today); MEDIUM for Hono 5 (7 days old) and the new Cloudflare test plugin docs coverage of DO + WebSocket tests.
- Architecture: MEDIUM-HIGH. DO patterns are from official docs; the Directory/TableRoom split, ticket auth and opaque tokens are design recommendations consistent with the project's ARCHITECTURE.md.
- Pitfalls: MEDIUM. Several are verified (TS/typescript-eslint peer, deprecated pool package, Zod CSP probe, Tauri origin); the Radix/CSP and secure-context items are assumptions to confirm in the installed build.

**Research date:** 2026-12-15
**Valid until:** 2026-12-29 for versions (fast-moving: Hono 5, vite, wrangler ship weekly); 2027-01-15 for architecture.
