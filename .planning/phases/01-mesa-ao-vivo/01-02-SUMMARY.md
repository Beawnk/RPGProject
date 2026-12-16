---
phase: 01-mesa-ao-vivo
plan: 02
subsystem: ui
tags: [react, vite, redux-toolkit, react-router, tailwind, shadcn, eslint, vitest, jsdom, workers-static-assets]
status: complete

requires:
  - "01-01: @rpg/core (ERROR_CODES, schemas, newClientCmdId, mergeEvents) and the HTTP API (devices, tables, snapshot)"
provides:
  - "React 19 SPA (Vite 8, RTK, createHashRouter, Tailwind 4 dark tokens, 15 shadcn components) served by the Worker as static assets"
  - "Platform interface + browserPlatform (host-scoped localStorage token, same-origin apiBase)"
  - "services/api.ts (apiFetch, ApiError, createDevice, getMe, createTable, getSnapshot) and services/prefs.ts (last table id)"
  - "RTK slices identity (loadIdentity, ensureDevice, checked flag) and table (snapshotLoaded, eventsReceived, seatsUpdated via mergeEvents, openTable)"
  - "S3 Criar mesa with JS validation, pt-BR errors and clientCmdId reuse on retry; minimal S5 with SystemLine"
  - "strings.ts: all visible pt-BR text, errorText Record<ErrorCode>, networkError, messageForError"
  - "Root eslint.config.js with the literal-text / raw-HTML / inline-style guard for apps/desktop/src"
  - "scripts/with-local-worker.mjs (reusable local Worker runner) and npm run check:skeleton"
  - "Web CSP in apps/desktop/public/_headers (default-src 'self')"
affects: [01-03, 01-04, 01-05, 01-06, 01-07, 01-08, 01-09, 01-10, 01-11]

actuals:
  tokens: 21200
  tasks: 2
  commits: 5

tech-stack:
  added: ["react 19.3.1", "react-router 8.5.3", "@reduxjs/toolkit 2.16.0", "react-redux 9.3.1", "tailwindcss 4.3.5", "radix-ui 1.8.4", "lucide-react 1.89.0", "class-variance-authority 0.7.1", "clsx 2.1.1", "tailwind-merge 3.7.3", "tw-animate-css 1.4.0", "jsdom 31.0.1", "@testing-library/react 16.3.3", "@testing-library/user-event 14.6.14", "eslint-plugin-react-hooks 7.1.1", "eslint-plugin-react-refresh 0.5.8"]
  patterns:
    - "Every visible string lives in strings.ts; ESLint no-restricted-syntax rejects literal JSX text and literal aria-label/title/placeholder/alt outside components/ui"
    - "Server error codes reach the UI only through messageForError(error), which reads `code` from ApiError and from RTK's serialized unwrap() errors"
    - "Form validation runs on submit with the same core schemas the server uses; no `required` attribute (no OS-language bubbles)"
    - "One clientCmdId per create intent, kept across failed attempts and cleared on success"
    - "Client parses every API response with core schemas (Schema<T>), never importing zod directly"

key-files:
  created:
    - eslint.config.js
    - scripts/with-local-worker.mjs
    - scripts/skeleton-check.mjs
    - packages/core/src/responses.ts
    - apps/desktop/index.html
    - apps/desktop/vite.config.ts
    - apps/desktop/components.json
    - apps/desktop/public/_headers
    - apps/desktop/src/config.ts
    - apps/desktop/src/strings.ts
    - apps/desktop/src/strings.test.ts
    - apps/desktop/src/platform/browser.ts
    - apps/desktop/src/services/api.ts
    - apps/desktop/src/store/identitySlice.ts
    - apps/desktop/src/store/tableSlice.ts
    - apps/desktop/src/routes/CreateScreen.tsx
    - apps/desktop/src/routes/CreateScreen.test.tsx
    - apps/desktop/src/routes/TableScreen.tsx
    - apps/desktop/src/features/feed/SystemLine.tsx
  modified:
    - package.json
    - vitest.config.ts
    - packages/core/src/ids.ts
    - packages/core/src/index.ts

key-decisions:
  - "shadcn components pulled with `shadcn view` and rewritten by hand instead of `shadcn init/add`, because the new-york-v4 registry declares an unapproved npm package (`cn`) and init adds `shadcn` and fonts"
  - "A failed create keeps its clientCmdId and reuses it on retry, even if the table name was edited meanwhile: a create that reached the server is never duplicated (the server returns the first table)"
  - "ticket_invalid and internal show the same copy as a network failure ('Sem conexão com o servidor…'), as the plan specifies"
  - "eslint-plugin-react-refresh 0.5.8 exposes configs.vite as an object, not a function; used as an object"

patterns-established:
  - "messageForError(error, ctx?) is the single entry point from a thrown value to pt-BR text"
  - "with-local-worker.mjs refuses to start when 8787 already answers and kills only the process tree it spawned"

requirements-completed: [PLAT-03, PLAT-06, ACCS-04]

duration: 42min
completed: 2026-12-16
---

# Phase 1 Plan 02: SPA local que cria uma mesa, com erros em pt-BR e trava de lint Summary

**SPA React 19 servida pelo próprio Worker local: cria a mesa, mostra "{nome} criou a mesa." lido do SQLite do Durable Object, traduz os 12 códigos de erro para pt-BR e uma regra de ESLint impede texto visível fora do `strings.ts`.**

## Performance

- **Duration:** ~42 min (inclui a espera do checkpoint do tracer)
- **Started:** 2026-12-16T21:11Z (após o commit 3d75420)
- **Completed:** 2026-12-16T21:53Z
- **Tasks:** 2/2
- **Files modified:** 52 (sem contar package-lock.json)

## Accomplishments

- Tracer: a pessoa abre http://localhost:8787, digita o nome da mesa e o próprio nome, clica "Criar mesa" e cai na tela da mesa com "{nome} criou a mesa."; recarregar mantém a mesa e a identidade (verificado pela autora: "approved").
- `npm run check:skeleton` sobe o próprio `wrangler dev`, confere SPA em pt-BR, aparelho, mesa e `table.created` no snapshot, e libera a porta 8787 no fim.
- `errorText` cobre os 12 `ErrorCode` com o texto do UI-SPEC; `Record<ErrorCode, ...>` faz uma tradução faltando virar erro de compilação.
- "Criar mesa" valida no envio com os schemas do core, liga o erro ao campo (`aria-invalid`, `aria-describedby`), move o foco para o primeiro campo inválido, mostra "Criando…" com spinner e, numa falha, mostra o texto em pt-BR sem perder o que foi digitado; a nova tentativa reaproveita o mesmo `clientCmdId`.
- `eslint.config.js` (flat) com a trava de texto literal, `dangerouslySetInnerHTML` e `style`; testado com um arquivo descartável (texto solto e os quatro atributos geram erro).

## Task Commits

1. **Task 1 (tracer): Criar uma mesa no navegador e ver "{nome} criou a mesa."** - `56478d5` (feat)
   - Depois do checkpoint, o orquestrador registrou a aprovação dos install scripts: `f92e375` (chore)
2. **Task 2: Erros em pt-BR, mapa de códigos e trava de lint** (TDD)
   - RED `280d35b` (test)
   - GREEN `f03aa3a` (feat: strings + CreateScreen)
   - GREEN `c399432` (feat: eslint.config.js)

## Verification

- `npm run typecheck`: exit 0 (core, server, server/test, desktop)
- `npm run lint`: exit 0
- `npx vitest run`: 7 arquivos, 55 testes verdes (core, server, desktop)
- `npm run check:pins`: ok (4 manifests)
- `npm run build` + `npm run check:skeleton`: só linhas "ok:"; depois disso `/api/health` não responde (porta livre)
- `grep -c 'lang="pt-BR"' apps/desktop/index.html` = 1; `grep -c 'Mesa de RPG'` = 1

## Decisions Made

Ver `key-decisions` no frontmatter. A mais relevante para os próximos planos: `messageForError` é a única porta de um erro para texto, e ela entende tanto `ApiError` quanto o erro serializado que o `unwrap()` do RTK lança (o RTK copia `code`, mas não preserva a classe).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking, regra de dependências] shadcn init/add não rodou**
- **Found during:** Task 1
- **Issue:** o registry new-york-v4 do shadcn 4.24.1 declara a dependência npm `cn` (não aprovada), e `init` adicionaria `shadcn` e fontes.
- **Fix:** `components.json` escrito à mão; só os 6 pacotes aprovados instalados nas versões exatas; os 15 componentes obtidos com `npx shadcn@4.24.1 view` e reescritos (`from "cn"` → `@/lib/utils`, caminhos do registry → `@/components/ui/`, sem `"use client"`, `font-medium` → `font-semibold`).
- **Commit:** 56478d5

**2. [Rule 3 - Blocking] Novo `packages/core/src/responses.ts`**
- **Issue:** o cliente precisava validar respostas com schemas do core sem importar zod.
- **Fix:** `deviceIdentitySchema`, `createdDeviceSchema`, `createdTableSchema` e o tipo `Schema<T>`.
- **Commit:** 56478d5

**3. [Rule 1 - Bug] Tipo `FillRandom` do core**
- **Issue:** incompatível com a lib DOM (`crypto.getRandomValues`).
- **Fix:** `(bytes: Uint8Array<ArrayBuffer>) => Uint8Array`.
- **Commit:** 56478d5

**4. [Rule 2 - Missing critical] `identity.checked` e `ensureDevice` conferindo o token guardado**
- **Issue:** sem isso, o StartGate não sabia quando a checagem terminou e `ensureDevice` podia criar um segundo aparelho com um token válido já salvo.
- **Fix:** campo `checked` no slice; `ensureDevice` chama `identify()` antes de criar.
- **Commit:** 56478d5

**5. [Aprovação da autora] Install scripts de esbuild@0.28.2 e workerd@1.20261207.1**
- Bloco `allowScripts` no package.json raiz + `npm rebuild esbuild workerd`, commitado pelo orquestrador depois do checkpoint (`f92e375`).

**6. [Rule 3 - Blocking] `react-refresh` 0.5.8: `configs.vite` é objeto**
- **Found during:** Task 2
- **Issue:** o plano previa `reactRefresh.configs.vite()`; na versão aprovada a config é um objeto.
- **Fix:** usado `reactRefresh.configs.vite` sem chamar. `react-refresh/only-export-components` desligado em `components/ui/**` (o shadcn exporta variantes ao lado dos componentes).
- **Commit:** c399432

**7. [Rule 3 - Blocking] `no-useless-assignment` em `scripts/with-local-worker.mjs`**
- **Found during:** Task 2 (`npm run lint` precisa sair 0)
- **Fix:** removida a reatribuição redundante de `exitCode = 1` (o valor inicial já é 1).
- **Commit:** c399432

**8. [Rule 2] Seletores extras na trava de lint (A5)**
- **Issue:** os seletores da pesquisa pegam `placeholder="x"`, mas não `title={"x"}` nem `` aria-label={`x`} ``.
- **Fix:** dois seletores a mais (`JSXExpressionContainer > Literal` e `> TemplateLiteral`) para os quatro atributos.
- **Commit:** c399432

**9. [Rule 2] `messageForError` no `strings.ts`**
- **Issue:** o `unwrap()` do RTK lança um objeto serializado, não `ApiError`; um `instanceof` perderia o código vindo de `ensureDevice`.
- **Fix:** função que lê `code` de qualquer objeto e cai no texto de "sem conexão" quando não reconhece.
- **Commit:** f03aa3a

---

**Total deviations:** 9 (todas automáticas ou já aprovadas pela autora). Nenhuma mudou escopo.

## TDD Gate Compliance

- RED `280d35b` → GREEN `f03aa3a` / `c399432`. No RED, 21 de 24 testes falharam; os 3 que já passavam cobrem o que o tracer (Task 1) entregou de propósito (`lang`/título do index.html, sem atributo `required`, estado "Criando…"), e ficam como testes de regressão.

## Issues Encountered

None.

## Known Stubs

- `StartGate` é provisório por desenho do plano (sem mesa conhecida → `/criar`); o plano 01-08 o substitui pela árvore completa do UI-SPEC. O texto `strings.table.backToTables` e os estados de erro do S5 já existem, mas a navegação "Minhas mesas" (S4) só chega em 01-08. Não impedem o objetivo deste plano.

## Requirements

PLAT-03, PLAT-06 e ACCS-04 avançaram neste plano (parte web), mas não foram marcados como concluídos no REQUIREMENTS.md: os três seguem nos planos 01-03 (servidor publicado e app instalado com o cofre do sistema), 01-09 e 01-11 (smoke final), como no 01-01.

## Next Phase Readiness

- Plano 01-03 pode publicar o mesmo caminho no servidor e no app instalado: `platform/index.ts` só tem o ramo browser, e o ramo Tauri entra lá.
- `with-local-worker.mjs` está pronto para o smoke final (01-11).

## Self-Check: PASSED

- Arquivos: eslint.config.js, apps/desktop/src/strings.test.ts, apps/desktop/src/routes/CreateScreen.test.tsx, scripts/with-local-worker.mjs, apps/desktop/public/_headers existem.
- Commits: 56478d5, f92e375, 280d35b, f03aa3a, c399432 existem no `git log`.
