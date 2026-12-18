# Phase 2: Feed completo e segredos por assento - Research

**Researched:** 2026-12-17
**Domain:** Extending the Phase 1 event log (Cloudflare Durable Object `TableRoom`, SQLite) into a per-seat filtered feed: whispers, a chapter-less "Conversa" (OOC) channel, append-only edits, chapters, catch-up by `headSeq`, a server read cursor and seat recovery; plus the matching React/RTK client.
**Confidence:** HIGH for everything read from the repo (Phase 1 code is the source of truth and was read this session). MEDIUM for Cloudflare runtime behavior cited from docs. No new dependency is needed.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Sussurro (FEED-04, ACCS-06)
- **D-01:** **Qualquer participante sussurra para qualquer outro**: mestre para jogador, jogador para o mestre e jogador para jogador. O uso que a autora tem em mente é a conversa privada entre duas ou mais personagens que o resto do grupo não pode ouvir. **O mestre sempre lê todos os sussurros**, mesmo os que não são para ele. Quando quem escreve é jogador, a caixa de texto avisa que o mestre também vê, para ninguém achar que o mestre está de fora. (A autora primeiro escolheu "só mestre e jogador" e mudou para esta regra no fim da discussão.) — **Reversibility:** costly — o público fica gravado em cada evento (`audience`). Mudar a regra depois exige migrar eventos já guardados e rever o teste de vazamento.
- **D-02:** O sussurro vai para **um ou vários destinatários** de uma vez (grupo dividido). Quem recebe vê a lista de destinatários ("sussurro para Ana e Bia").
- **D-03:** Sussurro é um **destino, não um tipo**. Qualquer tipo de mensagem (narração, fala, ação, OOC) pode ir para "Todos" ou para "só Fulano(s)". Uma visão secreta é uma narração sussurrada, e uma pergunta de regra é um OOC sussurrado. O feed marca o sussurro e para quem ele foi.
- **D-04:** A autora **aceita** que um jogador perceba, pelos buracos na numeração (`seq`), que existiu algo que ele não recebeu. Isso não aparece na tela, só nas ferramentas de desenvolvedor, e nunca mostra o conteúdo. Fica uma numeração única por mesa, e a recuperação usa `headSeq`, nunca a busca de buracos.

#### OOC (FEED-03)
- **D-05:** O OOC é escrito num **painel separado** do feed da história, uma conversa da mesa como o canal off-topic de um servidor do Discord, e não um modo a mais no seletor de tipo. O painel tem visual mais discreto que a história. Qualquer participante escreve nele, o mestre também.
- **D-06:** Como o painel fica em relação ao feed (lado a lado, aba, gaveta, tela estreita) **é decidido pelo `/gsd-ui-phase 2`**, com pesquisa de apps parecidos. O planner não inventa esse layout. Regra fixa: o painel mostra quando chegou OOC novo que a pessoa ainda não viu.
- **D-07:** O painel OOC tem o mesmo **"para: Todos / só Fulano(s)"** do feed, com as regras de sussurro de D-01 a D-03 (inclusive a de o mestre ler tudo).
- **D-08:** O painel OOC **fica fora dos capítulos**: é uma conversa só para a mesa inteira, sem divisória de sessão, e aceita mensagens com ou sem capítulo aberto.

#### Edição (FEED-05)
- **D-09:** O autor **só edita** a própria mensagem de texto. Apagar mensagem não entra nesta fase (ver `<deferred>`). Rolagens (Fase 3) não podem ser editadas nem apagadas.
- **D-10:** **Todos veem a versão anterior**: além da marca "editada", qualquer um que recebeu a mensagem pode abrir o histórico dela. O histórico segue o público da mensagem original: o de um sussurro só aparece para quem recebeu o sussurro e para o mestre (o mesmo `visibleTo`). Como o histórico se abre na tela é decisão do UI-SPEC.
- **D-11:** **Sem prazo para editar**. No assíncrono a pessoa volta dias depois para corrigir, e a marca e o histórico protegem a mesa.
- **D-12:** A edição muda **só o texto**. Tipo e destino da mensagem ficam como estavam, porque mudar o destino de uma mensagem já enviada mostraria ou esconderia algo que as pessoas já viram. A edição é um **evento novo** no log (ex.: `message.edited` apontando para o `seq` original), nunca uma alteração no evento antigo, para a recuperação por `headSeq` continuar correta (`.planning/research/ARCHITECTURE.md`, anti-pattern "mutate in place").

#### Capítulos (FEED-06)
- **D-13:** **Cada capítulo é um chat separado.** O feed da história mostra um capítulo por vez, e um seletor lista os capítulos ("Sessão 1", "Sessão 2: O porão"…). Abrir um capítulo novo começa um chat limpo. Ao abrir a mesa, a pessoa cai no capítulo aberto. Se nenhum estiver aberto, cai no último encerrado, só para leitura, com o aviso de que o mestre ainda não abriu a próxima sessão. A cara do seletor e das telas fica para o UI-SPEC. — **Reversibility:** costly — o feed por capítulo define a leitura (snapshot, paginação, recuperação) e a tela da mesa. Voltar a um feed contínuo mexe nos dois lados.
- **D-14:** Nome: o app **numera sozinho** ("Sessão 3") e o mestre pode dar um **título opcional** ("Sessão 3: O porão"), como no vault.
- **D-15:** **Mensagens da história só com capítulo aberto.** Sem capítulo aberto, o feed da história é só leitura: a caixa de texto explica por quê, e o mestre vê o botão para abrir a próxima sessão. O painel OOC continua livre (D-08). Mesa nova começa sem capítulo, e o mestre abre a "Sessão 1".
- **D-16:** **Um capítulo aberto por vez.** Abrir o próximo encerra o atual sozinho. O mestre pode **reabrir o último encerrado** enquanto nenhum outro foi aberto depois dele.
  - **Ideia adiada (autora, 2026-12-17):** desfazer "abrir a próxima". Se o mestre se arrepender e ninguém tiver escrito na sessão nova, ele apaga a sessão recém-aberta e reabre a anterior. Fica para depois, fora desta fase.
  - **Emenda da autora (2026-12-17, no /gsd-ui-phase 2):** os dois caminhos existem, em lugares diferentes. "Encerrar sessão" fica no menu "⋯" do cabeçalho da mesa (onde também passa a ficar "Convidar"). "Abrir Sessão {n+1}" fica no rodapé da lista de sessões e funciona com uma sessão aberta, depois de uma confirmação que avisa que a atual vai ser encerrada. Detalhes em `02-UI-SPEC.md` (seções "Menu ⋯ da mesa" e "Trilho e lista de sessões").
- **D-17:** Sussurros pertencem ao capítulo em que foram enviados (aparecem no chat daquele capítulo, filtrados por `visibleTo`).
- **D-18:** As mensagens da história das mesas criadas na Fase 1, que nasceram sem capítulo, entram numa **"Sessão 1" já encerrada**. **Todos os dados atuais são de teste e podem ser descartados a qualquer momento** (decisão da autora, 2026-12-17): até a v1 ficar pronta não há jogo de verdade no servidor. Então, se migrar der mais trabalho que vale, o planner pode zerar as mesas de teste em vez de migrar. A migração de schema continua obrigatória, mas preservar dados não é. Zerar é ação visível para a autora e pede o ok dela antes.
- **D-19:** Abrir, encerrar, reabrir e dar título são **comandos do servidor** que só o assento `gm` pode chamar (`can` no `core`), e um assento sem interface (mestre IA do v2) pode chamar os mesmos comandos.

#### Recuperar assento (ACCS-05)
- **D-20:** O mestre gera um **código de recuperação para um assento específico** da mesa dele. Ele recupera **só aquele assento**, nunca as outras mesas da pessoa, e assim um mestre não consegue assumir alguém numa mesa que não é dele.
- **D-21:** O código tem o **mesmo formato do convite** (6 caracteres, `K7M-3QX`, alfabeto sem caracteres ambíguos), é digitado na **mesma tela de "entrar com código"** (o iniciante não procura outra tela), vale **uma vez**, por **24 horas**, e o mestre pode cancelar.
- **D-22:** Nesta fase o código **move** o assento para o aparelho novo, e o aparelho antigo perde o lugar. Se o antigo ainda existir, ao abrir a mesa ele vê em pt-BR que o lugar foi para outro aparelho. Vários aparelhos por pessoa ficam **só para a fase de contas** (confirmado pela autora em 2026-12-17); a Fase 2 não constrói vários aparelhos por assento.
- **D-23:** Assento duplicado: se a pessoa já tinha entrado de novo com o convite do grupo e ganhado um assento novo, **o assento antigo vence**. O aparelho fica com o assento antigo (o histórico dela), e o novo fica inativo e sai da lista de participantes. As mensagens que o assento novo mandou continuam no feed, com o nome.
- **D-24:** O critério 5 da fase vale para isto: no segundo computador, um participante iniciante recupera o próprio assento com o código do mestre, sem ajuda.

#### Fundações técnicas desta fase (obrigações, vindas do roadmap e do review da Fase 1)
- **D-25:** Um único **`visibleTo(record, seat)`** puro no `packages/core`, aplicado em **todo** caminho de saída: envio ao vivo (broadcast), snapshot e leitura de capítulo, recuperação, histórico de edição, painel OOC. Corrige o achado **IN-02** do `01-REVIEW.md`: hoje `snapshot()` e `broadcast()` ignoram a coluna `audience`.
- **D-26:** **Teste automático de vazamento** no CI: para cada assento (mestre, destinatário, terceiro jogador), confere o que o servidor envia ao vivo e ao carregar o histórico, e garante que o terceiro não recebe sussurro, nem a versão anterior de um sussurro editado.
- **D-27:** Recuperação ao reconectar por **`headSeq`** (nunca procurando buracos no `seq`, por causa de D-04), sem duplicar nem pular eventos, depois de queda de rede, notebook suspenso ou servidor reiniciado. Edições e mudanças de capítulo chegam pelo mesmo caminho.
- **D-28:** Corrigir o achado **IN-03** do `01-REVIEW.md`: um `webSocketMessage` que fecha o socket que manda qualquer frame além do `"ping"` (comandos nunca vão pelo socket), para um assento não conseguir manter a sala acordada. Rever os outros IN-* do review que tocam o feed (IN-01, texto com caracteres de controle e bidi, que agora aparecem também em sussurros e histórico).
- **D-29:** O ROADMAP lista um **cursor de leitura por assento no servidor** como fundação desta fase. Ele serve ao aviso de OOC novo (D-06) e é a base da divisória de não lidas da Fase 7 (que não entra aqui).
- **D-30:** Não fechar a porta para a **hierarquia saga > campanha > sessões** (ver `<deferred>`). Hoje o capítulo é filho da mesa, e a mesa vai poder virar uma campanha dentro de uma saga sem refazer capítulos nem eventos. Não usar nomes ou chaves que presumam que a mesa é o nível mais alto.

### Claude's Discretion
- Tamanho dos blocos e paginação dentro de um capítulo longo: abre com as mensagens mais recentes e busca as anteriores ao rolar para cima.
- Onde aparece a linha "Fulano entrou na mesa" (D-16 da Fase 1) agora que a história é por capítulo e pode não haver capítulo aberto.
- Se o mestre pode trocar o título de um capítulo depois de aberto.
- ~~Editar a própria mensagem num capítulo já encerrado: a leitura desta discussão é que continua possível.~~ **Decidido pela autora (2026-12-17, no /gsd-ui-phase 2):** não dá para editar em capítulo encerrado, só depois de reabri-lo (D-16). O servidor recusa. A Conversa (fora dos capítulos, D-08) continua editável. Ver `02-UI-SPEC.md`, "Edição".
- O que acontece com o nome quando o código de recuperação é usado num aparelho que ainda não tem identidade, e como a lista "Minhas mesas" do Directory acompanha a mudança de aparelho.
- Se a migração D-18 cria a "Sessão 1" também em mesas que só têm eventos de sistema (criação, entrada).
- Formato exato dos eventos novos (`message.edited`, `chapter.opened/closed/reopened`, OOC) e da versão do protocolo do socket.

> Note: the approved `02-UI-SPEC.md` already settled several of these discretion items (pagination 50/200px, system lines in the Conversa, GM can retitle any chapter, no name field on recovery). This research treats those UI-SPEC answers as contract and only designs the server/protocol side behind them.

### Deferred Ideas (OUT OF SCOPE)

#### Mudança pedida no roadmap: sistema de contas (decisão da autora em 2026-12-17)
- **Fase nova, inserida logo depois da Fase 3**, porque o login social depende do deep link que chega na Fase 3. Aplicar com `/gsd-phase` (inserir a fase) e atualizar REQUIREMENTS/PROJECT; a discussão da Fase 2 **não** fez essas mudanças.
- Conta **obrigatória para entrar**, com **e-mail e senha** e opção de **entrar com Discord e com Google**. A identidade passa a ser da pessoa, com vários aparelhos ao mesmo tempo (o que a autora pediu para a recuperação, D-22).
- **Reverte o ACCS-03** ("entra só com nome, sem cadastro de e-mail e senha", hoje entregue) e a linha "Sistema de contas pesado (e-mail, senha, perfil)" do Fora de escopo do REQUIREMENTS. A autora decidiu sabendo que isso põe um cadastro na frente do amigo iniciante.
- **Não** precisa levar as identidades de aparelho que existem hoje para as contas: tudo até a v1 é teste e pode ser descartado (autora, 2026-12-17). A fase precisa resolver "esqueci a senha" (envio de e-mail = serviço e dependência novos, com aprovação da autora). Pontos a pesquisar: hash de senha no Worker (limite de CPU do plano grátis), OAuth do Google e do Discord pelo navegador do sistema com volta por deep link, e o que o código de recuperação do mestre (D-20 a D-23) vira quando todo mundo tiver conta.

#### Outras ideias
- **Hierarquia saga > campanha > sessões**, como no vault: separar segredos do mestre e fichas entre sagas. Fase futura; a Fase 2 só não pode impedir (D-30).
- **Apagar a própria mensagem de texto** (deixando a marca "mensagem apagada"): recurso novo, fora do FEED-05.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description (REQUIREMENTS.md) | Research Support |
|----|-------------------------------|------------------|
| ACCS-05 | Participante recupera o próprio assento em outro aparelho com um convite de recuperação gerado pelo mestre | Pattern 7 (recovery codes in `TableRoom`, code namespace shared with invites in `Directory`, seat move, `seat_moves`, ticket purge, socket close 4001), Pitfalls 6-9 |
| ACCS-06 | Cada participante ocupa um assento com papel (mestre ou jogador), e o servidor só envia a cada assento o que ele pode ver | Pattern 1 (`visibleTo` in core), Pattern 2 (single outbound chokepoint in `TableRoom`), leak test (Validation Architecture) |
| FEED-03 | Qualquer participante escreve fora da personagem (OOC), com visual mais discreto e fora do diário | Pattern 3 (Conversa = events with `chapter_number IS NULL`, type `ooc`, `post:ooc` for both roles) |
| FEED-04 | Qualquer participante sussurra para um ou mais participantes; só eles e o mestre veem a mensagem | Pattern 1 (`audience` = `{kind:'whisper', to}` stored as intent), `recipientsSchema` + `validateRecipients` |
| FEED-05 | Autor edita a própria mensagem de texto, que fica marcada como editada; rolagens não podem ser editadas nem apagadas | Pattern 4 (`message.edited` event with copied audience/chapter, `applyEdits`, versions endpoint), Pitfall 4 |
| FEED-06 | Mestre abre e encerra sessões (capítulos), que podem durar vários dias | Pattern 5 (`chapters` table keyed by number, lifecycle events, `canReopen`), migration v4 (D-18) |
| FEED-08 | Ao reconectar, o app recupera tudo o que perdeu, sem duplicar nem pular eventos | Pattern 6 (catch-up `after=` with `scannedThrough`, client `syncedThrough`), Pitfalls 1-3, `evictDurableObject` tests |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- Stack is fixed by the "TL;DR: current stack" table: React 19.3 + Redux Toolkit 2.16 + TypeScript `~6.0.3` + Tailwind 4.3 (tokens as CSS variables, shadcn copies), Hono 5.0.0 on Workers, Durable Objects SQLite (`TableRoom` per table + `Directory`), Zod 4.6 (jitless) in `packages/core`, Vitest 5.1 + `@cloudflare/vitest-plugin` 1.11. Older Vue/JS rows are superseded.
- Business rules are pure functions in `packages/core`, tested with Vitest; RTK slices and server handlers stay thin shells.
- Code identifiers in English; every visible text in pt-BR, centralized in `apps/desktop/src/strings.ts` (errors through `errorText: Record<ErrorCode, ...>`).
- No CSS-in-JS, no inline `style={{}}`, no hex in components; user text rendered as text nodes only (no HTML/Markdown).
- Commands over HTTP with idempotent `clientCmdId`; the socket only carries server pushes (and the `"ping"` heartbeat).
- **Every new dependency needs the author's approval before install.** This research needs none.
- Never read or edit `.env`; deploy is manual from the author's machine (`npm run deploy`).
- GSD project: all changes go through GSD commands.
- Free plan limits matter: 100k requests/day, 5M rows read/day, 100k rows written/day for DO SQLite; exceeding fails with errors, never billing `[CITED: developers.cloudflare.com/durable-objects/platform/pricing/]`.

## Summary

Phase 1 left a clean base that this phase extends, not replaces. `TableRoom` already has an append-only `events` table whose `seq` is the SQLite rowid, an unused `audience TEXT NOT NULL DEFAULT 'table'` column, a `UNIQUE (seat_id, client_cmd_id)` idempotency key, one-time WebSocket tickets stored in SQL, sockets accepted with the Hibernation API and tagged with the seat id, and a client that opens the socket first and then reads the snapshot and merges by `seq` `[VERIFIED: apps/server/src/rooms/TableRoom.ts, migrations.ts, apps/desktop/src/services/socket.ts]`. The two holes the review named are real: `snapshot()` reads `SELECT ... FROM events ORDER BY seq` for anyone with a seat, and `broadcast()` sends one identical string to every socket (IN-02), and the class has no `webSocketMessage` (IN-03).

The design that fits everything decided so far is: **store intent, filter at the edge.** Each event stores who wrote it and the chosen recipients (`audience = {kind:'table'}` or `{kind:'whisper', to:[seatIds]}`), never a precomputed "who can see". One pure `visibleTo(event, viewer)` in core encodes D-01 (author, recipients, and any `gm` seat see a whisper). Every outbound path in `TableRoom` goes through two private helpers only (`fanOutEvents` for the socket, `readVisible` for every HTTP read), and an integration test with a canary string proves a third seat never sees a whisper, its edit, or its versions on any path. Edits are new `message.edited` events that copy the original's audience and chapter, so `visibleTo` needs no lookup and catch-up stays a plain "everything after seq N". Chapters are rows keyed by number with lifecycle events; the Conversa is simply events with no chapter. Catch-up is `GET /events?after=N` returning visible events plus `scannedThrough` and `headSeq`, which is what lets a client advance past seqs it is not allowed to see (D-04) without looping.

The riskiest parts are not the filtering but the state edges: a catch-up loop that never advances when the last rows are all hidden, a recovered seat whose old device still holds a valid WebSocket ticket, a client that appends live events to a chapter window that does not reach the end, and the GM using a recovery code on their own device. Each is listed as a pitfall with the concrete guard.

**Primary recommendation:** Build in this order: core schemas and rules (`visibleTo`, audience, chapters, edits, sync, text normalization) → `TableRoom` migration v4 + the two outbound chokepoints + `webSocketMessage` + the leak test skeleton → commands (post with `channel`/`to`, edit, chapters, read cursor) → recovery (room + Directory + routes) → client sync (protocol v2, windows, catch-up) → UI from `02-UI-SPEC.md` → smoke/skeleton scripts, deploy, two-computer UAT.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Who may see an event (`visibleTo`), whisper recipient rules, edit/chapter/reopen rules, unread count, sync cursor math, text normalization | `packages/core` (pure TS) | Client and Worker import it | Same function decides on the server and predicts on the client; Vitest-testable without a network |
| Event log, chapters, edits, read cursors, recovery codes, seat moves, per-socket fan-out | Durable Object `TableRoom` | — | Single-threaded per table: `seq`, "one open chapter" and seat moves serialize for free |
| Code namespace (invite + recovery codes are unique across all tables), "Minhas mesas" index incl. moved tables | Durable Object `Directory` | — | Already owns `invite_codes` and `memberships` |
| Routing, auth gate, rate limits, Zod at the edge, optional auth on preview | Worker (Hono) | — | Thin; forwards typed input to the room over RPC |
| Chapter windows, Conversa window, catch-up loop, which chapter is on screen, GM "Sussurros" tab filter, local "seen whispers" | Browser/Client (RTK + services) | core helpers | Presentation state only; the client never decides visibility (UI-SPEC rule) |
| Recovery-code entry | Client S2 `JoinScreen` (same field as invites) | Worker preview/join routes | D-21: one screen for both code kinds |

## Standard Stack

No library changes. Everything below is already installed and pinned `[VERIFIED: node_modules/*/package.json read this session]`.

### Core
| Library | Version | Purpose | Why |
|---------|---------|---------|-----|
| Durable Objects SQLite + Hibernation API | runtime (`compatibility_date` `2026-11-15`) | Event log, per-socket fan-out | Already the backend; `getWebSockets(tag)` and `getTags(ws)` filter sockets by the seat tag given at `acceptWebSocket` `[VERIFIED: apps/server/worker-configuration.d.ts:528-534]` |
| Hono | 5.0.0 | New routes | Same pattern as `routes/tables.ts` |
| Zod | 4.6.7 | New schemas (audience, chapters, edits, protocol v2) | Imported through `packages/core/src/zod.ts` (jitless) |
| partysocket | 1.3.0 | Client socket | Has `shouldReconnectOnClose(event)` to stop reconnecting on a "seat moved" close `[VERIFIED: node_modules/partysocket/ws-DfTZCobx.d.ts:64, dist/ws.js:453-461]` |
| @reduxjs/toolkit | 2.16.0 | Client state | Thin slices calling core |
| radix-ui | 1.8.4 | `tabs`, `popover`, `checkbox`, `dropdown-menu` primitives for the 4 new shadcn copies | `@radix-ui/react-tabs`, `-popover`, `-checkbox`, `-dropdown-menu` are present in `node_modules` `[VERIFIED: ls node_modules/@radix-ui]` |

### Supporting (test)
| Library | Version | Purpose |
|---------|---------|---------|
| vitest | 5.1.2 | All tests |
| @cloudflare/vitest-plugin | 1.11.1 | Real DOs/WebSockets in workerd; `evictDurableObject(stub, { webSockets: "close" })` simulates a server restart, default eviction hibernates sockets `[VERIFIED: node_modules/@cloudflare/vitest-plugin/types/cloudflare-test.d.ts:40-72]` |

### New dependencies (need approval)
**None.** The shadcn components are copied with `shadcn view` and only import `radix-ui`, `lucide-react` and `cn`, all approved. If a `shadcn view` output asks for another package, it goes back to the author first (UI-SPEC "Registry Safety").

## Package Legitimacy Audit

No external package is installed in this phase, so the gate has nothing to check.

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| (none) | — | — | — | — | — | — |

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
 Client (React SPA, Tauri or browser)
   │  HTTP commands (Bearer, clientCmdId)            ▲ HTTP reads (snapshot, pages, catch-up, versions)
   │  post{channel,type,text,to} / edit / chapter /  │   each answer = visibleTo-filtered events
   │  read-cursor / recovery                         │   + scannedThrough + headSeq (+ seats, chapters)
   ▼                                                 │
 Worker (Hono): auth gate → rate limit → Zod parse → RPC to the room
   │                                    │
   │ code → table, memberships          │ getByName(tableId)
   ▼                                    ▼
 Directory DO                      TableRoom DO (one per table, single-threaded)
  invite_codes (invite+recovery)    ┌───────────────────────────────────────────────┐
  memberships (+ moved_at)          │ command → core rules (can, validateRecipients,│
                                    │   editRefusal, canReopen) → transactionSync:   │
                                    │   INSERT event(s) / update chapters, seats     │
                                    │        │ commit                                │
                                    │        ▼                                       │
                                    │ fanOutEvents(events):                          │
                                    │   for each socket → seat tag → Viewer          │
                                    │   → events.filter(visibleTo) → send if any     │
                                    │ readVisible(viewer, query): batch SELECT →     │
                                    │   filter(visibleTo) → until N visible/exhausted│
                                    └───────────────────────────────────────────────┘
                                                    │ WebSocket push {v:2,...}
                                                    ▼
 Client socket: "open" → (first time) snapshot | (after drop) catch-up loop after=syncedThrough
   → core.applySync → RTK windows (story chapter window, Conversa window) → rows → UI
```

### Recommended Project Structure (new and changed files)

```
packages/core/src/
├── visibility.ts     # audienceSchema, Viewer, visibleTo, visibleOnly, validateRecipients
├── chapters.ts       # chapterSchema, chapterStatus, nextChapterNumber, canReopen, chapterTitleSchema
├── edits.ts          # editMessageSchema, editRefusal, applyEdits (current text + editedAt per seq)
├── sync.ts           # catchUpPageSchema, advance rules (syncedThrough), routeIncoming (window merge)
├── unread.ts         # countUnread(events, cursor, viewer)
├── recovery.ts       # RECOVERY_TTL_MS use, recoveryStatus, recovery preview schema
├── events.ts         # event types + tableEventSchema v2 (chapterNumber, audience, targetSeq)
├── messages.ts       # postMessageSchema v2 (channel + to)
├── seats.ts          # seat status, new SeatActions
├── protocol.ts       # serverMessageSchema v2 (+ "chapters")
├── errors.ts         # new error codes
└── text.ts           # IN-01 normalization
apps/server/src/
├── rooms/TableRoom.ts      # fanOutEvents, readVisible, new RPC methods, webSocketMessage
├── rooms/migrations.ts     # TableRoom v4, Directory v3
├── rooms/Directory.ts      # moveMembership, listTables with moved
└── http/routes/
    ├── tables.ts           # messages, edits, versions, events (catch-up), pages, read-cursor
    ├── chapters.ts         # open / close / reopen / title (GM)
    ├── recovery.ts         # GM: get/create/revoke a seat's recovery code
    └── invites.ts          # preview + join dispatch by code kind, optional auth on preview
apps/server/test/
├── leak.test.ts  chapters.test.ts  edits.test.ts  catchup.test.ts
├── conversation.test.ts  recovery.test.ts  migration.test.ts  socket-inbound.test.ts
apps/desktop/src/
├── services/sync.ts (or inside socket.ts)  # catch-up loop, seat-moved handling
├── store/tableSlice.ts                      # windows, chapters, syncedThrough, unread
└── features/{conversation,chapters,whisper,edit,recovery}/...   # per UI-SPEC
```

### Pattern 1: Store intent, decide visibility in one pure function

**What:** The event stores author and chosen recipients. Visibility is computed, never stored. This keeps D-01 reversible in code (the GM-reads-all rule lives in one `if`), instead of baked into every row.

```ts
// packages/core/src/visibility.ts  (new; values below are the proposed contract)
import { z } from "./zod";
import { MAX_PLAYERS } from "./limits";
import type { Role } from "./seats";

export const audienceSchema = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("table") }),
	// to = chosen recipients (seat ids), never the author, never "the GM because GM reads all".
	z.object({ kind: z.literal("whisper"), to: z.string().array().min(1).max(MAX_PLAYERS) }),
]);
export type Audience = z.infer<typeof audienceSchema>;
export type Viewer = { id: string; role: Role };

/** D-01, D-25: the only place that decides whether a seat may receive a record. */
export function visibleTo(record: { seatId: string; audience: Audience }, viewer: Viewer): boolean {
	if (record.audience.kind === "table") return true;
	if (viewer.role === "gm") return true; // D-01: the GM reads every whisper
	return record.seatId === viewer.id || record.audience.to.includes(viewer.id);
}
```

`MAX_PLAYERS = 6` `[VERIFIED: packages/core/src/limits.ts:2 — "export const MAX_PLAYERS = 6;"]` is the right cap: a GM author can whisper to at most 6 players, a player to at most 5 players + the GM.

**Recipient validation (server, pure in core):** `validateRecipients(seats, authorSeatId, to)` returns ok only if `to` is deduplicated, non-empty for a whisper, excludes the author, and every id is an **active** seat of this table. Empty `to` means "Todos". Anything else → `invalid_input` (the UI already prevents it; the UI-SPEC "destinatário que saiu" copy is client-side).

**Storage:** keep the existing `audience` column for the kind (`'table' | 'whisper'`) and add `recipients TEXT` (JSON array, sorted, NULL for table). `toEvent` parses it back. Existing rows (`audience` default `'table'`, recipients NULL) need no data change `[VERIFIED: apps/server/src/rooms/migrations.ts:82-91 — "audience TEXT NOT NULL DEFAULT 'table'"]`.

### Pattern 2: Exactly two outbound chokepoints in `TableRoom`

**What:** D-25 says "every outbound path". Make that structural: the only code in `TableRoom` that turns event rows into a response or a frame is `fanOutEvents` (socket) and `readVisible` (HTTP). Snapshot, chapter pages, Conversa pages, catch-up and versions all call `readVisible`.

```ts
// apps/server/src/rooms/TableRoom.ts (sketch)
private viewers(): Map<string, Viewer> {
	// active seats only: an inactive seat (D-23) or a moved device gets nothing
	const rows = this.sql.exec<{ id: string; role: string }>(
		"SELECT id, role FROM seats WHERE status = 'active'").toArray();
	return new Map(rows.map((r) => [r.id, { id: r.id, role: r.role as Role }]));
}

/** D-25: live path. Each socket gets only what its seat may see; nothing when nothing is visible. */
private fanOutEvents(events: TableEvent[]): void {
	const viewers = this.viewers();
	for (const ws of this.ctx.getWebSockets()) {
		if (ws.readyState !== WebSocket.OPEN) continue;
		const seatId = (ws.deserializeAttachment() as SocketAttachment | null)?.seatId;
		const viewer = seatId ? viewers.get(seatId) : undefined;
		if (!viewer) continue;
		const visible = events.filter((event) => visibleTo(event, viewer));
		if (visible.length === 0) continue;
		try { ws.send(JSON.stringify({ v: 2, type: "events", events: visible } satisfies ServerMessage)); }
		catch { /* socket died; its close handler cleans up */ }
	}
}

/**
 * D-25: read path. Scans `where` in seq order in batches, keeps visible rows until `limit`
 * are found or rows run out. Returns the last scanned seq so callers can page past hidden rows.
 */
private readVisible(viewer: Viewer, q: { where: string; params: unknown[]; order: "ASC" | "DESC"; limit: number })
	: { events: TableEvent[]; scannedThrough: number | null; exhausted: boolean } { /* ... */ }
```

The existing `broadcast(message)` stays only for `seats`, `presence` and `chapters` (no event content). The socket attachment already carries `seatId` and sockets are tagged with it `[VERIFIED: TableRoom.ts:401-402 — "this.ctx.acceptWebSocket(server, [seatId]); server.serializeAttachment({ seatId, connectedAt: now } ..."]`, and attachments survive hibernation (16,384-byte limit) `[CITED: developers.cloudflare.com/durable-objects/best-practices/websockets/]`.

### Pattern 3: The Conversa is "events with no chapter"

- Story events: `type ∈ {narration, action, speech}`, `chapter_number` = the open chapter (server-assigned).
- Conversa events: `type = "ooc"` and the table system lines (`table.created`, `member.joined`, new `seat.recovered`), all with `chapter_number IS NULL`. The UI-SPEC puts system lines in the Conversa, which also answers the "Fulano entrou na mesa" discretion item.
- `post:ooc` allowed for both roles; story keeps Phase 1 rules (`gm: post:narration`, `player: post:action|post:speech`) `[VERIFIED: packages/core/src/seats.ts:19-24 — 'SeatAction = "post:narration" | "post:action" | "post:speech" | "invite:manage"'; gm: ["post:narration", "invite:manage"], player: ["post:action", "post:speech"]]`. Add `"post:ooc"` (both), `"chapter:manage"` and `"seat:recover"` (GM).

```ts
// packages/core/src/messages.ts (v2, proposed)
export const recipientsSchema = uuidSchema.array().max(MAX_PLAYERS); // [] = Todos
export const postMessageSchema = z.discriminatedUnion("channel", [
	z.object({ channel: z.literal("story"), type: z.enum(["narration", "action", "speech"]),
		text: messageTextSchema, to: recipientsSchema, clientCmdId: clientCmdIdSchema }).strict(),
	z.object({ channel: z.literal("conversation"),
		text: messageTextSchema, to: recipientsSchema, clientCmdId: clientCmdIdSchema }).strict(),
]);
```

Story post with no open chapter → `no_open_chapter`. The server assigns the currently open chapter (the composer is only enabled when the reader is on the open chapter, and the UI-SPEC moves readers to a newly opened chapter automatically, so "send to the open chapter" matches what the person sees).

### Pattern 4: Edits as events that carry their own visibility

```ts
// message.edited row: seat_id = editor (= author), body = new full text, target_seq = original seq,
// audience/recipients COPIED from the original, chapter_number COPIED from the original.
```

Why copy: `visibleTo(editEvent, viewer)` then works without a join, catch-up stays "all events after N", and an edit of a whisper can never reach a third seat (D-26). Server checks (pure `editRefusal` in core): original exists and is a text message (`narration | action | speech | ooc`, never an edit, a system line or, from Phase 3, a roll) → `invalid_input`; editor seat is the original author → `not_author`; story original in a closed chapter → `chapter_closed`; idempotent per `(seat_id, client_cmd_id)` like posts.

- **Current text:** `applyEdits(events)` in core: for each message seq, the body of the highest-seq `message.edited` targeting it, plus `editedAt`.
- **Pages include edits:** a page response = visible messages + the **latest** visible edit targeting each returned message (even if that edit's seq is outside the page range). Without this, an old page shows stale text (Pitfall 4).
- **Versions (D6):** `GET /api/tables/:id/messages/:seq/versions` → checks `visibleTo(original, viewer)` (404 `not_member`-style refusal otherwise; recommend reusing `table_not_found`-like neutral answer so existence is not leaked, see Security), returns `[original, ...edits]` ordered by seq. The UI-SPEC wants D6 loaded from the server with loading/error states, so pages carry only the latest edit and D6 fetches the full list.
- **Live:** the edit event is fanned out like any event; the client updates in place (UI-SPEC: no scroll change, no "Novas mensagens").

### Pattern 5: Chapters keyed by number, lifecycle as events

```sql
CREATE TABLE chapters (
	number INTEGER PRIMARY KEY,      -- "Sessão {n}"; per table, so it presumes nothing above the table (D-30)
	title TEXT,                      -- NULL = no title (max 60, UI-SPEC D4/D5)
	opened_at INTEGER NOT NULL,
	closed_at INTEGER                -- NULL = open; at most one open, enforced in the transaction
)
```

Keying by number (not a UUID) keeps routes readable (`/chapters/3/close`), makes the D-18 migration expressible in plain SQL (runMigrations only runs SQL strings) and is still per-table, so a future saga > campaign layer just puts the table under a campaign (D-30).

Commands (all `can(seat, "chapter:manage")`, all in one `transactionSync`, then fan-out + `chapters` push):

| Command | Route | Effect |
|---------|-------|--------|
| Open next | `POST /api/tables/:id/chapters` `{ title?, clientCmdId }` | If one is open: set `closed_at`, append `chapter.closed`. Insert chapter `max+1`, append `chapter.opened` (`client_cmd_id` on this event gives idempotency: a retry returns the same chapter) |
| Close | `POST /api/tables/:id/chapters/:n/close` | Open → closed + `chapter.closed`; already closed → ok no-op |
| Reopen | `POST /api/tables/:id/chapters/:n/reopen` | Only if `canReopen(chapters, n)`: n is the highest number, closed, and nothing is open (D-16). Append `chapter.reopened`. Else `chapter_not_reopenable` |
| Title | `PATCH /api/tables/:id/chapters/:n` `{ title }` | State only (no event); push `chapters` |

**Feed lines:** render "Sessão {n} começou" from the chapter row (`opened_at`), as the first row of a chapter window when `hasMoreBefore` is false. Render "encerrada" and "reabriu" from `chapter.closed` / `chapter.reopened` events, at their seq. `chapter.opened` events stay in the log (history, catch-up, future AI) but are not a feed row. This is what makes the D-18 migration clean (see Runtime State Inventory) and matches the UI-SPEC rule "Chegou ao começo: aparece a linha de início da sessão".

### Pattern 6: Catch-up by `headSeq` with a scan cursor (FEED-08)

Server: `GET /api/tables/:id/events?after=<seq>` → `readVisible(viewer, seq > after ASC, limit 200)`:

```ts
// packages/core/src/sync.ts (proposed)
export const catchUpPageSchema = z.object({
	events: tableEventSchema.array(),
	scannedThrough: z.number().int().nonnegative(), // last seq the server LOOKED AT (visible or not)
	headSeq: z.number().int().nonnegative(),        // MAX(seq) of the table at read time
	seats: seatSchema.array(),
	chapters: chapterSchema.array(),
	conversationUnread: z.number().int().nonnegative(),
});
```

Client algorithm (same "socket first" order Phase 1 already uses `[VERIFIED: apps/desktop/src/services/socket.ts:89-104]`):

```
on socket "open":
  if no snapshot yet: snapshot → windows; syncedThrough = snapshot.headSeq
  else: live = false
        loop: page = GET events?after=syncedThrough
              apply page.events (merge by seq into the right window, apply edits)
              replace seats/chapters/unread from the page
              syncedThrough = page.scannedThrough
              until syncedThrough >= page.headSeq   (cap: CATCH_UP_MAX_PAGES, then reload snapshot)
        live = true
on live "events": merge into windows immediately (dedupe by seq);
                  if live: syncedThrough = max(syncedThrough, max seq of the frame)
on close/error: live = false (stop advancing from frames)
```

Why this is gap-free: the socket is accepted before the read runs; the room is single-threaded, so every event with seq ≤ `headSeq` is in the read and every later one is sent on the already-open socket after its commit. Why it never loops: the cursor moves by `scannedThrough`, not by the last visible seq (Pitfall 1). Why no duplicates: `mergeEvents` dedupes by seq `[VERIFIED: packages/core/src/events.ts:28-36]`. Server restart: hibernated sockets stay connected across a normal deploy, a forced update or eviction with close drops them `[CITED: developers.cloudflare.com/durable-objects/best-practices/websockets/]`; either way the client reconnects and runs the loop.

**Window routing (core `routeIncoming`):** an incoming event goes to the Conversa window if `chapterNumber === null`; to the story window if it belongs to the chapter on screen **and** that window reaches the end (`hasMoreAfter === false`); an edit is applied to whichever window holds its `targetSeq`; lifecycle events update chapter state; anything else is dropped (it will load when that chapter is opened).

### Pattern 7: Seat recovery (ACCS-05)

Room tables:

```sql
CREATE TABLE recovery_codes (
	code TEXT PRIMARY KEY, seat_id TEXT NOT NULL,
	created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
	revoked_at INTEGER, used_at INTEGER, used_by_device_id TEXT
);
CREATE TABLE seat_moves (device_id TEXT PRIMARY KEY, seat_id TEXT NOT NULL, moved_at INTEGER NOT NULL);
```

- **Code namespace:** allocate with the existing `Directory.allocateInviteCode(tableId, now)` (codes unique across all tables and kinds, never reused) and the same `try/finally` release as `POST /invite` `[VERIFIED: apps/server/src/http/routes/tables.ts:78-100]`. Same alphabet/length/format functions (`INVITE_ALPHABET`, `INVITE_CODE_LENGTH = 6`) `[VERIFIED: packages/core/src/invite.ts:6-7 — 'INVITE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"', 'INVITE_CODE_LENGTH = 6']`. New core constant `RECOVERY_TTL_MS = 24 * 60 * 60 * 1000`.
- **GM routes:** `GET|POST|DELETE /api/tables/:id/seats/:seatId/recovery` (`can(seat, "seat:recover")`, target must be an active **player** seat). One active code per seat; a new POST revokes the previous one in the same transaction (mirrors invites).
- **Kind dispatch lives in the room:** `GET /api/invites/:code/preview` and `POST /api/invites/:code/join` keep their URLs (D-21: same screen). `Directory.tableForCode` stays kind-agnostic; the room looks in `invites` then `recovery_codes` and answers a union `{ kind: "invite", ... } | { kind: "recovery", seatName, tableName, status, expiresAt, replacesSeatName? }`. No Directory migration is needed for the kind.
- **Preview with optional auth:** `replacesSeatName` (UI-SPEC D-23 line) needs to know the caller's device, so the preview route reads the Bearer header if present (same hash lookup as `requireDevice`) and ignores it when absent or invalid. The route stays public.
- **Redeem (one `transactionSync` in the room):** status check (`recovery_expired | recovery_used | recovery_revoked`); if `used_by_device_id === deviceId` → idempotent success (lets a retry repair the Directory); refuse if the caller's existing seat here is the GM seat (`forbidden`); if the caller has another seat B here → B: `status = 'inactive'`, `device_id = NULL` (D-23); record `seat_moves(oldDevice, A)`; `UPDATE seats SET device_id = caller, display_name = <caller's device name>` for A; mark code used; **`DELETE FROM ws_tickets WHERE seat_id IN (A, B)`**; append `seat.recovered` (Conversa line). After commit: close sockets tagged A with `4001 "seat_moved"`, sockets tagged B with `1012` (they reconnect as A); push `seats`.
- **Directory:** `moveMembership(oldDeviceId, newDeviceId, tableId, tableName, role, now)` in one call: mark the old row `moved_at = now` (not delete) and upsert the new one. `listTables` returns `{ tables, moved: [{ tableId, tableName, movedAt }] }` so S4 can show "Seu lugar na mesa {mesa} foi para outro aparelho." (the error body carries only a code, so the name must come from here). A later normal join by the old device clears `moved_at`.
- **Old device:** `seatOf(device)` finds nothing; snapshot/ticket/catch-up then check `seat_moves` and answer `seat_moved` (HTTP 410, never 401: the client treats any 401 except `ticket_invalid` as "device unknown" and forgets the token `[VERIFIED: apps/desktop/src/services/api.ts:104-111]`).
- **Name for a device with no identity:** the client creates the device with the seat name from the preview, then redeems (UI-SPEC: no name field on recovery). No server change.

### Anti-Patterns to Avoid
- **Filtering in the client:** anything sent to a socket is readable in devtools. The GM "Sussurros" tab is a client filter over data the GM is allowed to have; that is fine. Hiding a whisper from a player in the UI is never fine.
- **Mutating the original event on edit:** breaks catch-up for clients past that seq (ARCHITECTURE.md anti-pattern). The D-18 migration's one-time `UPDATE events SET chapter_number` is a schema migration before any client knows chapters, not a runtime edit.
- **Detecting gaps in `seq`:** hidden events consume seqs (D-04). Always `headSeq` / `scannedThrough`.
- **Storing "who can see" (e.g., expanding the GM into the recipient list):** makes D-01 irreversible without a data migration.
- **One shared `JSON.stringify` for all sockets:** that is today's `broadcast()`; keep it only for `seats`/`presence`/`chapters`.
- **`setInterval`/timers in the room:** prevent hibernation (project rule). Recovery expiry is checked at read time (like invites), no alarm.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Reconnecting socket, backoff | Own reconnect loop | `partysocket` 1.3.0 (already used) + `shouldReconnectOnClose` | Already tuned (2 missed pongs, 10 s connect timeout, 3 s grace) |
| Stopping reconnects for a moved seat | A flag polled around the socket | `shouldReconnectOnClose: (e) => e.code !== SEAT_MOVED_CLOSE` and, in the URL provider, `socket.close()` on `ApiError("seat_moved")` | `_handleClose` checks the option before `_connect()`; `close()` sets `_shouldReconnect = false` `[VERIFIED: node_modules/partysocket/dist/ws.js:211-214, 453-461]` |
| Server restart in tests | Killing workerd / mocks | `evictDurableObject(stub, { webSockets: "close" })`; hibernation: default `evictDurableObject(stub)` | Official test helper, storage preserved |
| Unique code across tables | New allocator | `Directory.allocateInviteCode` + `releaseInviteCode` | Collision check, never reuses a code |
| Tabs, popover, checkbox, menu | Custom widgets | shadcn copies over `radix-ui` 1.8.4 | Focus, keyboard and ARIA handled |
| Name/id formatting lists | String concat | `Intl.ListFormat('pt-BR')`, `Intl.DateTimeFormat('pt-BR')` | UI-SPEC requires them; built into the platform |
| Migrations | Ad-hoc `CREATE IF NOT EXISTS` | Append entries to `TABLE_ROOM_MIGRATIONS` / `DIRECTORY_MIGRATIONS` | One transaction per version with the version bump `[VERIFIED: migrations.ts:9-30]` |

**Key insight:** the hard part of this phase is consistency across many read paths, not any single algorithm. Fewer code paths (two chokepoints, one `visibleTo`, one sync loop) beat clever ones.

## Runtime State Inventory

This phase migrates stored data and changes the wire protocol, so the live state outside git matters.

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| Stored data | Production `TableRoom` objects (test tables, `schema_version` 3) and the `Directory` (`schema_version` 2) on `rpgmesa.bsineleck.workers.dev`. All data is test data (D-18). Migrations run lazily in each object's constructor when it already has `_meta` `[VERIFIED: TableRoom.ts:111-118]` | Code: TableRoom migration v4, Directory v3 (below). Data: legacy story messages → closed "Sessão 1" (plain SQL in v4). Tables with only system events get **no** chapter (they start like a new table; system lines go to the Conversa) |
| Live service config | `wrangler.jsonc` bindings (`TABLE_ROOM`, `DIRECTORY`, `PUBLIC_LIMITER`, `MESSAGE_LIMITER`) `[VERIFIED: apps/server/wrangler.jsonc]` | None: new limits reuse the two limiter bindings with new keys (`read:`, `cursor:`), like WR-01 did |
| OS-registered state | Author's Phase 1 installed app (NSIS) and its token in Windows Credential Manager; no friend installed yet ("the friend played through the web build, so no friend has installed yet") `[VERIFIED: .planning/STATE.md, Blockers]` | The Phase 1 installed client speaks protocol v1 and will not parse v2 snapshots: author reinstalls from the next CI build (no updater until Phase 3, IN-05). Web clients update on `npm run deploy` |
| Secrets/env vars | None touched (device tokens are hashed in `Directory.devices`; no new secret) | None |
| Build artifacts | `apps/desktop/dist` is served by the Worker; a deploy rebuilds it | Deploy server and web client together (`npm run deploy` already builds first) |

**Migration v4 (TableRoom), all plain SQL, one transaction:**

```sql
ALTER TABLE events ADD COLUMN chapter_number INTEGER;
ALTER TABLE events ADD COLUMN recipients TEXT;
ALTER TABLE events ADD COLUMN target_seq INTEGER;
CREATE INDEX events_by_chapter ON events (chapter_number, seq);
CREATE INDEX events_by_target ON events (target_seq) WHERE target_seq IS NOT NULL;
CREATE TABLE chapters (number INTEGER PRIMARY KEY, title TEXT, opened_at INTEGER NOT NULL, closed_at INTEGER);
CREATE TABLE read_cursors (seat_id TEXT NOT NULL, channel TEXT NOT NULL, seq INTEGER NOT NULL, PRIMARY KEY (seat_id, channel));
CREATE TABLE recovery_codes (...);  -- Pattern 7
CREATE TABLE seat_moves (...);      -- Pattern 7
-- seats rebuild: nullable device_id (D-23 inactive seat has no device), status, IN-09 kind CHECK
CREATE TABLE seats_v4 (
	id TEXT PRIMARY KEY, device_id TEXT UNIQUE,
	role TEXT NOT NULL CHECK (role IN ('gm', 'player')),
	kind TEXT NOT NULL DEFAULT 'human' CHECK (kind IN ('human', 'ai')),
	status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
	display_name TEXT NOT NULL, joined_at INTEGER NOT NULL);
INSERT INTO seats_v4 (id, device_id, role, kind, display_name, joined_at)
	SELECT id, device_id, role, kind, display_name, joined_at FROM seats;
DROP TABLE seats;
ALTER TABLE seats_v4 RENAME TO seats;
-- D-18: legacy story messages become a closed "Sessão 1"
INSERT INTO chapters (number, title, opened_at, closed_at)
	SELECT 1, NULL, MIN(created_at), MAX(created_at) FROM events
	WHERE type IN ('narration', 'action', 'speech') HAVING COUNT(*) > 0;
UPDATE events SET chapter_number = 1 WHERE type IN ('narration', 'action', 'speech');
INSERT INTO events (type, seat_id, body, audience, chapter_number, created_at)
	SELECT 'chapter.closed', (SELECT id FROM seats WHERE role = 'gm' ORDER BY joined_at LIMIT 1),
	       '', 'table', 1, closed_at FROM chapters WHERE number = 1;
```

Current seats schema being rebuilt: `device_id TEXT NOT NULL UNIQUE`, `role ... CHECK (role IN ('gm', 'player'))`, `kind TEXT NOT NULL DEFAULT 'human'` (no CHECK) `[VERIFIED: migrations.ts:73-80]`. SQLite cannot drop `NOT NULL` with `ALTER`, hence the rebuild; there are no foreign keys to worry about. **Directory v3:** `ALTER TABLE memberships ADD COLUMN moved_at INTEGER;`

Migrating is cheaper than wiping here: wiping a Durable Object's data needs code anyway (`ctx.storage.deleteAll()` per object, with the table ids enumerated from the Directory), and "zerar" is an author-visible action (D-18). See Open Questions for the author.

## Common Pitfalls

### Pitfall 1: Catch-up loop that never advances
**What goes wrong:** the client sends `after=lastVisibleSeq`; if the 200 rows after it are all whispers between other players, the server returns `[]` and the client asks the same thing forever.
**How to avoid:** the response carries `scannedThrough` (last seq examined) and the client moves its cursor to it. Same for pages: the next `before` cursor is the smallest scanned seq, not the smallest visible one.
**Warning signs:** a catch-up test where the third seat misses 250 consecutive hidden events hangs or keeps requesting.

### Pitfall 2: Live frames advancing the cursor while catching up
**What goes wrong:** a live event with seq 105 arrives while `after=100` is in flight; the client sets its cursor to 105; the catch-up fails; the next reconnect asks `after=105` and 101-104 are skipped.
**How to avoid:** live frames advance `syncedThrough` only after a catch-up loop completed on the current socket (`live = true`); frames are still merged into the windows immediately.

### Pitfall 3: Appending to a window that does not reach the end
**What goes wrong:** a closed chapter opened at its beginning (UI-SPEC: 50 first messages, `hasMoreAfter = true`) gets reopened; live messages are appended after message 50 and messages 51..N are never loaded (a "pulada").
**How to avoid:** append new events to a window only when `hasMoreAfter === false`; edits targeting already loaded messages apply regardless (keyed by `targetSeq`).

### Pitfall 4: Old pages showing stale text
**What goes wrong:** loading an older page returns the original message, but its edit has a much higher seq, outside the page.
**How to avoid:** every page includes the latest visible edit targeting each returned message (indexed by `events_by_target`).

### Pitfall 5: Edit event without the original's audience
**What goes wrong:** the edit is stored with `audience = 'table'` (the default) and the new text of a whisper reaches everyone.
**How to avoid:** the server copies `audience`, `recipients` and `chapter_number` from the original inside the same transaction; the client never sends audience on an edit (`editMessageSchema` is `.strict()` with only `text` and `clientCmdId`). The leak test edits a whisper with a second canary.

### Pitfall 6: Old device keeps a valid WebSocket ticket after recovery
**What goes wrong:** `ws_tickets` binds a ticket to a **seat**, not a device `[VERIFIED: migrations.ts:105-109; TableRoom.ts:364-368]`. A ticket the old device fetched seconds before the move still opens a socket as seat A for up to 60 s.
**How to avoid:** `DELETE FROM ws_tickets WHERE seat_id IN (A, B)` in the recovery transaction, and close existing sockets tagged A/B after commit.

### Pitfall 7: Recovery code used on the GM's own device
**What goes wrong:** D-23 says "the new seat becomes inactive"; if the caller's seat here is the GM seat, the table loses its GM.
**How to avoid:** refuse (`forbidden`) when the caller's existing seat in this table has `role = 'gm'`; and only player seats can get a code.

### Pitfall 8: Capacity and lists counting inactive seats
**What goes wrong:** `playerCount()` counts every player row `[VERIFIED: TableRoom.ts:575-580 — "SELECT COUNT(*) AS n FROM seats WHERE role = 'player'"]`, so an inactive duplicate seat (D-23) blocks the invite as "full"; presence, "Para:" and Participantes show a ghost.
**How to avoid:** `AND status = 'active'` in `playerCount`, `viewers()`, `seatOf`; the `seats` push includes inactive seats (with `status`) only so old messages keep their author name.

### Pitfall 9: The old device looping on tickets
**What goes wrong:** after the move, `wsTicket` fails inside partysocket's URL provider; partysocket's `.catch` calls `_handleError` → `_connect()` again, forever (and burns the per-device write budget).
**How to avoid:** in `socket.ts`, catch `ApiError` with `seat_moved` (or `not_member`/`table_not_found`) in the provider, dispatch the "seat moved" state and call `socket.close()` (sets `_shouldReconnect = false`), plus `shouldReconnectOnClose` for the 4001 close.

### Pitfall 10: `seq` reuse if rows are ever deleted
**What goes wrong:** `seq INTEGER PRIMARY KEY` without `AUTOINCREMENT` reuses `max(rowid)+1`; deleting the newest events (e.g., a partial wipe) would hand an old seq to a new event, and clients that saw the old one would keep stale content.
**How to avoid:** never `DELETE FROM events`. If the author chooses to wipe, wipe the whole object (`deleteAll`) so every client must re-snapshot.

### Pitfall 11: Normalizing away emoji
**What goes wrong:** IN-01 suggests dropping `\p{Cf}`; that includes U+200D ZWJ, which joins emoji sequences (family, profession emoji), so "woman technologist" (woman + ZWJ + laptop) splits into two emoji.
**How to avoid:** message text: drop C0 controls except `\t`/`\n` (CR is already normalized), C1, and bidi embedding/override/isolate controls (U+202A–U+202E, U+2066–U+2069). Names: drop `\p{Cf}` **except** U+200D. Render names inside `<bdi>` so a right-to-left name cannot flip the text after it. Client counter and server use the same `normalizeText`/`countChars`, so they stay in sync `[VERIFIED: packages/core/src/text.ts:1-21]`.

### Pitfall 12: Scripts and tests that assume Phase 1 shapes
**What goes wrong:** `scripts/smoke.mjs` posts `{ type: "narration", text, clientCmdId }` with no open chapter and matches `m.type === "events"`; `scripts/skeleton-check.mjs` looks for `"table.created"` in the snapshot `[VERIFIED: scripts/smoke.mjs:150-230, skeleton-check.mjs:53-58]`. Both break with `no_open_chapter` and the v2 snapshot.
**How to avoid:** update both in the same plan as the protocol change (open "Sessão 1" first; snapshot keeps `table.created` inside the Conversa page).

## Code Examples

### `webSocketMessage` (IN-03, D-28)

```ts
// TableRoom: the client only ever sends "ping", which the auto-response answers without
// waking the object. Anything else is a bug or abuse: close it (commands go over HTTP).
webSocketMessage(ws: WebSocket): void {
	try {
		ws.close(1008, "commands go over HTTP");
	} catch {
		// Already closing.
	}
}
```

The signature is `webSocketMessage?(ws: WebSocket, message: string | ArrayBuffer)` `[VERIFIED: apps/server/worker-configuration.d.ts:479]`. Auto-response (`setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"))`, already set in the constructor) answers "without waking WebSockets in hibernation" `[CITED: developers.cloudflare.com/durable-objects/api/state/]`; that the handler is not called for the auto-answered `"ping"` is stated only indirectly, so a workerd test must prove `"ping"` still gets `"pong"` and the socket stays open while `"hello"` closes it (Assumption A1).

### Client: stopping reconnects for a moved seat

```ts
// apps/desktop/src/services/socket.ts (sketch)
export const SEAT_MOVED_CLOSE = 4001; // core constant, shared with the server
const socket = new ReconnectingWebSocket(
	async () => {
		try {
			const ticket = await wsTicket(tableId);
			return `${platform.wsBase()}/api/tables/${encodeURIComponent(tableId)}/ws?t=${encodeURIComponent(ticket)}`;
		} catch (error) {
			if (error instanceof ApiError && error.code === "seat_moved") {
				dispatch(seatMoved({ tableId }));
				socket.close(); // partysocket: _shouldReconnect = false, no more attempts
			}
			throw error;
		}
	},
	undefined,
	{
		maxEnqueuedMessages: 0,
		connectionTimeout: WS_CONNECT_TIMEOUT_MS,
		shouldReconnectOnClose: (event) => event.code !== SEAT_MOVED_CLOSE,
	},
);
```

Close codes 1000-4999 (except 1004, 1005, 1006, 1015) are sendable from a Durable Object `[CITED: developers.cloudflare.com/durable-objects/best-practices/websockets/]`; the ticket path above is the source of truth if a close code is ever lost (Assumption A2).

### Unread count (D-29), pure

```ts
// packages/core/src/unread.ts (proposed)
export function countUnread(events: readonly TableEvent[], cursor: number, viewer: Viewer): number {
	return events.filter((e) =>
		e.type === "ooc" && e.chapterNumber === null && e.seq > cursor &&
		e.seatId !== viewer.id && visibleTo(e, viewer)).length;
}
```

Server: `PUT /api/tables/:id/read-cursor` `{ channel: "conversation", seq }` → `seq = MAX(seq, ?)` (monotonic; refuse `seq > headSeq`). The snapshot and every catch-up page carry `conversationUnread` computed server-side over rows after the cursor (capped at 10 is enough for "9+"), so the count is right even when the unread messages are older than the loaded window. The client debounces cursor writes (UI-SPEC "sem pressa (agrupado)").

## State of the Art (inside this repo)

| Phase 1 approach | Phase 2 approach | Impact |
|------------------|------------------|--------|
| Whole feed in `snapshot()`, re-read on every reconnect | Snapshot = current chapter window (50) + Conversa window (50) + `headSeq`; reconnect = catch-up `after=` | Feed size no longer grows the reconnect cost |
| `broadcast()` same frame to all | `fanOutEvents` per seat with `visibleTo` | Closes IN-02 |
| Protocol `v: 1` | Protocol `v: 2` (events carry `chapterNumber`, `audience`, `targetSeq`; new `chapters` push) | Old clients ignore v2 frames (they `safeParse` and drop) and fail on the v2 snapshot: reinstall the author's Phase 1 app |
| `seats.device_id NOT NULL UNIQUE` | Nullable unique + `status` | Allows inactive seats (D-23) |

Current protocol for reference: `z.object({ v: z.literal(1), type: z.literal("events"), events: tableEventSchema.array() })`, `"seats"`, `"presence"` `[VERIFIED: packages/core/src/protocol.ts:10-15]`. Current event types: `"table.created", "member.joined", "narration", "action", "speech"` `[VERIFIED: packages/core/src/events.ts:4-10]`.

## Proposed new error codes

Current list: `"invalid_input", "unauthorized", "forbidden", "not_member", "table_not_found", "invite_not_found", "invite_expired", "invite_revoked", "table_full", "rate_limited", "ticket_invalid", "internal"` `[VERIFIED: packages/core/src/errors.ts:4-17]`. `HTTP_STATUS` is a `Record<ErrorCode, ...>` and `errorText` is `Record<ErrorCode, ...>`, so adding a code without status and pt-BR text is a compile error `[VERIFIED: errors.ts:21-34; apps/desktop/src/strings.ts:215-218]`.

| Code | HTTP | When | pt-BR copy source |
|------|------|------|-------------------|
| `seat_moved` | 410 | Old device after recovery (snapshot, ticket, catch-up, commands) | UI-SPEC "lugar foi para outro aparelho" |
| `recovery_expired` / `recovery_used` / `recovery_revoked` | 410 | Redeem/preview of a recovery code | UI-SPEC Copywriting |
| `no_open_chapter` | 409 | Story post with no open chapter | UI-SPEC compositor notice |
| `chapter_closed` | 409 | Edit of a story message in a closed chapter | UI-SPEC "A sessão foi encerrada e a mensagem não pode mais ser editada." |
| `chapter_not_reopenable` | 409 | Reopen breaking D-16 | UI-SPEC "Não foi possível mudar a sessão. Tente de novo." |
| `not_author` | 403 | Edit by someone else | UI-SPEC edit error |

IN-04 (every unknown `/api` route answers `table_not_found`) gets more likely to bite with ~10 new routes and an installed client older than the server; adding a generic `not_found` code for `app.notFound` is a one-line fix worth folding in.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The auto-answered `"ping"` never reaches `webSocketMessage`, so closing on any message does not close healthy sockets | Code Examples (IN-03) | Every client would be disconnected every 25 s. Guarded by a workerd test before shipping |
| A2 | A close code 4001 sent by the DO reaches the WebView2/browser `CloseEvent.code` unchanged | Pattern 7, socket sketch | Old device keeps reconnecting until the ticket path answers `seat_moved` (still correct, slower) |
| A3 | SQLite table rebuild (`CREATE`/`INSERT SELECT`/`DROP`/`ALTER ... RENAME`) runs inside `transactionSync` in DO SQLite | Runtime State Inventory | Migration fails on deploy; caught by a migration test that builds a v3 room first |
| A4 | Rows scanned by a query count as "rows read" (DO pricing points to D1's rules; not fetched), so the two new indexes matter | Migration v4 | Higher rows-read usage without indexes; irrelevant at 2-7 users either way |
| A5 | Keeping the reading position when older messages are prepended is best done manually (save `scrollHeight` before, add the difference to `scrollTop` in a layout effect), because native CSS scroll anchoring is not available in every WebView the app targets | UI pagination | A visible jump on some platforms; the manual approach works everywhere |
| A6 | 200 rows per catch-up page and a cap of 5 pages (1,000 events) before falling back to a fresh snapshot are enough for async absences | Pattern 6 | A longer absence reloads the windows (jumps to the end) instead of keeping the scroll |

## Open Questions for the author

(Decisões de produto que o CONTEXT não fechou. Cada uma tem uma recomendação, mas a decisão é da autora.)

> **RESOLVIDAS pela autora em 2026-12-18:** 1 = A (migrar), 2 = A (aceitar até a 3.1 e avisar no guia), 3 = A (recarregar acima de ~1.000). Registradas como D-31, D-32 e D-33 no `02-CONTEXT.md`.

1. **Mesas de teste da Fase 1: migrar ou zerar (D-18)?**
   - A) **Migrar** (recomendado): a migração v4 coloca as mensagens da história numa "Sessão 1" encerrada, tudo em SQL, e a mesa continua funcionando. Prós: nenhum passo manual em produção; o teste de dois computadores pode usar uma mesa antiga. Contras: uma migração com dados para testar (um teste a mais).
   - B) **Zerar**: apagar todas as mesas de teste. Prós: nada de dado antigo. Contras: zerar um Durable Object também exige código (apagar cada objeto pelo id que o Directory conhece) e é uma ação em produção que pede seu ok; dá mais trabalho que migrar.
   - Recomendação: A.

2. **E se quem perder o aparelho for o mestre?** A Fase 2 só gera código para assento de jogador, e quem gera é o mestre. Se o mestre perde o computador, ninguém consegue recuperar o lugar dele até a Fase 3.1 (contas).
   - A) **Aceitar até a 3.1** (recomendado): avisar no guia que o mestre deve guardar o aparelho; a conta resolve de vez na 3.1. Prós: nada novo agora. Contras: uma mesa pode ficar sem mestre se o PC dele quebrar.
   - B) O mestre pode gerar um código para o **próprio** assento enquanto ainda tem o aparelho (troca planejada de computador). Prós: cobre a troca de PC do mestre. Contras: mais uma tela e mais um caso no teste; não resolve aparelho perdido.
   - C) Um segundo jogador "de confiança" pode gerar código para o mestre. Contras: cria um papel novo, foge do escopo.
   - Recomendação: A, com B anotada como ideia para a 3.1.

3. **Ausência muito longa (milhares de mensagens perdidas).** Ao reconectar, o app busca o que perdeu de 200 em 200. Acima de cerca de 1.000 eventos, recomendo recarregar a sessão aberta e a Conversa do jeito de quem acabou de abrir a mesa (vai para o fim), em vez de buscar tudo. Nada se perde: o que ficou para trás aparece ao rolar para cima.
   - A) **Recarregar acima de ~1.000** (recomendado): rápido e simples.
   - B) Buscar tudo sempre: mantém a posição de leitura, mas pode demorar e gastar mais da cota grátis numa volta de vários dias.
   - Recomendação: A.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | build, tests | ✓ | v26.15.0 | — |
| npm | workspaces | ✓ | 11.21.3 | — |
| wrangler (local workerd) | server tests, dev, deploy | ✓ | 4.172.1 | — |
| Cloudflare account + deployed Worker | UAT (criteria 4-5), smoke:prod | ✓ (Phase 1 deploy) | — | — |
| Two computers + a beginner friend | Criterion 5 (D-24), cross-cutting rule | author-arranged | — | None: manual UAT is required |

**Missing dependencies with no fallback:** none for building; the two-computer UAT needs the author's scheduling.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 5.1.2; server project uses `@cloudflare/vitest-plugin` 1.11.1 (real workerd, DOs, WebSockets) |
| Config file | root `vitest.config.ts` (projects `packages/core`, `apps/server`, `apps/desktop`); `apps/server/vitest.config.ts` (`testTimeout: 15000`) |
| Quick run command | `npx vitest run --project core` (or `--project server` / `--project desktop` for the area touched) |
| Full suite command | `npm run typecheck && npm run lint && npx vitest run` (same as CI) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| ACCS-06 | `visibleTo` matrix: table/whisper × author/recipient/GM/third/inactive | unit (core) | `npx vitest run --project core visibility` | ❌ Wave 0 |
| ACCS-06, FEED-04 | **Leak test (D-26):** GM, Ana (recipient), Bia (third) and Caio; scenarios GM→Ana, Ana→GM, Ana→Bia (GM not recipient), Ana→Bia+Caio, in story and Conversa; then edit each whisper with a second canary. For every seat collect every socket frame and every HTTP body (snapshot, chapter page before/after, Conversa page, catch-up, versions, also after `evictDurableObject` hibernation) and assert the **raw JSON text** contains the canary only for allowed seats | integration (workerd) | `npx vitest run --project server leak` | ❌ Wave 0 |
| FEED-04 | Recipient validation (author, duplicates, inactive, other table's seat, >6) → `invalid_input` | unit + integration | `--project core visibility`, `--project server conversation` | ❌ |
| FEED-03 | Both roles post `ooc`, with or without open chapter; system lines land in the Conversa | integration | `--project server conversation` | ❌ |
| FEED-05 | Author edits (story open chapter, Conversa anytime); `not_author`; `chapter_closed`; idempotent retry; edit copies audience/chapter; page includes latest edit; versions endpoint filtered; `applyEdits` | unit + integration | `--project core edits`, `--project server edits` | ❌ |
| FEED-06 | Open (closes current), close, reopen per D-16, title; player gets `forbidden`; story post without chapter → `no_open_chapter`; idempotent open; migration v3→v4 moves legacy story into closed Sessão 1 | unit + integration | `--project core chapters`, `--project server chapters migration` | ❌ |
| FEED-08 | Catch-up: drop a socket, post N events incl. hidden ones and an edit and a chapter change, reconnect, `after=` returns exactly the visible missing set; 250 consecutive hidden events advance via `scannedThrough`; after `evictDurableObject(stub, { webSockets: "close" })` the client-side loop recovers with no duplicate/missing seq | integration + unit (core `sync`) + desktop (fake partysocket, as in `socket.test.ts`) | `--project server catchup`, `--project core sync`, `--project desktop socket` | ❌ |
| FEED-08 | IN-03: `"ping"` still answered and socket open; any other frame closes it | integration | `--project server socket-inbound` | ❌ |
| ACCS-05 | GM-only code for a player seat; preview kinds; redeem moves seat; old device → `seat_moved` on snapshot/ticket; old sockets closed 4001; tickets purged; D-23 duplicate seat inactive and frees capacity; GM-device refusal; expired/used/revoked; idempotent retry repairs Directory; S4 `moved` list | integration + unit (`recoveryStatus`) + desktop (JoinScreen recovery preview, socket stops) | `--project server recovery`, `--project desktop JoinScreen` | ❌ |
| IN-01 | Bidi/control stripping keeps ZWJ emoji; names stripped of `\p{Cf}` but ZWJ | unit | `--project core text` | ✅ (extend) |
| All | Two computers on the deployed Worker: whisper seen only by the right people; OOC + edit mark; chapter open/close across days; Wi-Fi off / laptop sleep / `wrangler deploy` mid-conversation; beginner recovers seat with the GM's code unaided | manual UAT | — | manual-only (cross-cutting rule, D-24) |

### Sampling Rate
- **Per task commit:** the project's quick command for the area touched.
- **Per wave merge:** `npx vitest run` + `npm run typecheck`.
- **Phase gate:** full suite green, `npm run smoke:local` with the updated script, deploy, `npm run smoke:prod`, then the two-computer UAT before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `packages/core/test/visibility.test.ts`, `chapters.test.ts`, `edits.test.ts`, `sync.test.ts`, `unread.test.ts`, `recovery.test.ts`
- [ ] `apps/server/test/leak.test.ts` (with a helper that records raw frames and raw HTTP bodies per seat), `chapters.test.ts`, `edits.test.ts`, `catchup.test.ts`, `conversation.test.ts`, `recovery.test.ts`, `migration.test.ts` (seed a v3 room via `runInDurableObject`, then run v4), `socket-inbound.test.ts`
- [ ] Extend `apps/server/test/helpers.ts`: `openChapter`, `postWhisper`, `edit`, `catchUp`, `rawFrames` on `Client`
- [ ] Update existing tests that post story messages without a chapter (`messages.test.ts`, `ws.test.ts`) and that parse v1 frames
- [ ] `scripts/smoke.mjs` and `scripts/skeleton-check.mjs` updated for v2 (Pitfall 12)

## Security Domain

### Applicable ASVS Categories (Level 1)

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes (recovery code is a credential) | 31^6 code space, single use, 24 h, revocable, per-IP rate limit on preview/join (`PUBLIC_LIMITER`, 30/60 s), bound to one seat of one table |
| V3 Session Management | yes | Recovery purges seat tickets and closes old sockets; old device gets `seat_moved`; device tokens unchanged |
| V4 Access Control | yes (core of the phase) | `visibleTo` on two chokepoints; `can()` for `chapter:manage`, `seat:recover`, posts; author check for edits; target must be a player seat |
| V5 Input Validation | yes | Zod `.strict()` at the Worker and again in the room; `validateRecipients`; IN-01 text normalization; `uuidSchema` on ids, integer parse on chapter numbers and seqs |
| V6 Cryptography | yes (randomness only) | `crypto.getRandomValues` with rejection sampling for codes (existing `generateInviteCode`) |
| V7 Error handling/logging | yes | Codes only; `onError` fingerprint unchanged; never log canary/whisper bodies or codes |

### Known Threat Patterns for this phase

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Whisper reaches a third seat via a forgotten read path (pages, catch-up, versions, edit event, unread count) | Information disclosure | Two chokepoints + canary leak test over every path, including after hibernation |
| Edit changes a whisper's audience | Tampering / disclosure | Edit schema has no audience; server copies it from the original |
| Versions endpoint confirms a hidden message exists | Information disclosure | Answer the same neutral not-found for "does not exist" and "not visible to you" |
| Old device or stale ticket acts as the recovered seat | Spoofing | Ticket purge + socket close + `seat_moved` on every RPC |
| GM takes over a player's seat in the GM's own table | Elevation (by design) | Accepted by design (D-20 limits it to the GM's table); log a `seat.recovered` line in the Conversa so the move is visible to everyone |
| Recovery code brute force | Spoofing | Same per-IP limiter as invites; codes expire in 24 h; one active per seat |
| A member keeps the room awake with socket frames (IN-03) | DoS | `webSocketMessage` closes the socket |
| Page/catch-up read spam burning the 5M rows/day | DoS | Per-device `read:` bucket on `MESSAGE_LIMITER` (no new binding), indexes, page size caps |
| Bidi/control characters spoof names or reverse text in whispers/history | Spoofing | IN-01 normalization + `<bdi>` for names |
| `seq` gaps reveal that hidden events exist | Information disclosure | Accepted (D-04); content never leaves |

## Sources

### Primary (HIGH confidence, read this session)
- `apps/server/src/rooms/TableRoom.ts`, `migrations.ts`, `Directory.ts`; `apps/server/src/http/*`; `apps/server/test/helpers.ts`, `ws.test.ts`; `apps/server/wrangler.jsonc`; `apps/server/worker-configuration.d.ts`
- `packages/core/src/*` (events, messages, seats, protocol, invite, limits, text, errors, commands, ids)
- `apps/desktop/src/services/socket.ts`, `api.ts`; `store/tableSlice.ts`, `connectionSlice.ts`, `store.ts`; `features/feed/rows.ts`; `routes/JoinScreen.tsx`; `strings.ts` (errorText)
- `node_modules/partysocket` 1.3.0 (`dist/ws.js`, `ws-DfTZCobx.d.ts`); `node_modules/@cloudflare/vitest-plugin/types/cloudflare-test.d.ts` 1.11.1
- Planning: `02-CONTEXT.md`, `02-UI-SPEC.md`, `REQUIREMENTS.md`, `ROADMAP.md`, `STATE.md`, `01-REVIEW.md`, `01-REVIEW-FIX.md`, `01-SECURITY.md`, `01-VERIFICATION.md`, `deferred-items.md`, `research/ARCHITECTURE.md`
- Author's vault notes: `Codigo/partysocket - reconexão nervosa em rede lenta.md`, `Codigo/Estado no React para app de eventos via WebSocket - Redux Toolkit vs Zustand.md`

### Secondary (MEDIUM, official docs fetched this session)
- https://developers.cloudflare.com/durable-objects/api/state/ (auto-response without waking, `getWebSockets(tag)`, tags max 10 × 256 chars, `web_socket_auto_reply_to_close` default from 2026-04-07)
- https://developers.cloudflare.com/durable-objects/best-practices/websockets/ (attachments 16,384 bytes, hibernated sockets survive deploys except forced updates, sendable close codes)
- https://developers.cloudflare.com/durable-objects/platform/pricing/ (free rows read/written per day; errors, not billing)

### Tertiary (LOW)
- None used for decisions.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH (nothing new; installed versions read from `node_modules`).
- Architecture: HIGH for the server/protocol design (derived from the actual code and locked decisions); MEDIUM for client window routing details (new code, covered by tests).
- Pitfalls: HIGH (each tied to a specific line of current code or a library source line).

**Research date:** 2026-12-17
**Valid until:** 2027-01-16 (stable stack; revisit if `wrangler`/compatibility date or partysocket changes)
