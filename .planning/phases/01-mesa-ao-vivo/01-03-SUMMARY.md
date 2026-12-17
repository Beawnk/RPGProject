---
phase: 01-mesa-ao-vivo
plan: 03
subsystem: infra
tags: [tauri, rust, keyring, csp, nsis, cors, hono, github-actions, cloudflare-workers, deploy]
status: complete

requires:
  - "01-01: Worker + Durable Objects API (devices, tables, snapshot) and the approved crate/action pins in 01-DEPENDENCIES.md"
  - "01-02: React SPA, Platform interface + browserPlatform, PRODUCTION_SERVER_URL in apps/desktop/src/config.ts"
provides:
  - "Tauri 2 shell (crate rpgproject / lib rpgproject_lib) with token_get/token_set/token_clear in Windows Credential Manager under service dev.bea.rpgproject"
  - "tauri.conf.json: identity Mesa de RPG, strict CSP limited to self/ipc/the production Worker, NSIS currentUser PortugueseBR, only core:default"
  - "tauriPlatform + Platform.wsBase() on both platforms; platform = isTauri() ? tauriPlatform : browserPlatform"
  - "corsMiddleware on /api/* allowing only http://tauri.localhost (ALLOWED_ORIGINS)"
  - "CI workflow: full check on ubuntu-latest + NSIS installer artifact mesa-de-rpg-windows-nsis from windows-latest"
  - "Public repo https://github.com/Beawnk/RPGProject and Worker live at https://rpgmesa.bsineleck.workers.dev (author actions, D-27/D-28)"
affects: [01-04, 01-05, 01-06, 01-07, 01-08, 01-09, 01-10, 01-11, 03-distribuicao]

actuals:
  tokens: 7500      # chars/4 over hand-written diff (~19.9k chars) + this SUMMARY; generated Cargo.lock (~117k chars) and binary icons excluded
  tasks: 3
  commits: 4        # 11eb577, 8167923, 1f8fba3 (checkpoint record) + final docs commit

tech-stack:
  added: ["tauri 2.13.0 (crate)", "tauri-build 2.8.0", "keyring 4.2.0", "serde 1.0.230", "serde_json 1.0.157", "actions/checkout v7", "actions/setup-node v7", "actions/upload-artifact v7"]
  patterns:
    - "Every server address in the client derives from PRODUCTION_SERVER_URL; a test fails if tauri.conf.json connect-src drifts from it"
    - "Keyring account and browser storage key include the server host (device-token@HOST), so a dev token never reaches production"
    - "CORS is the first middleware on /api/*, so preflights are answered before the auth gate"
    - "Deploy stays manual from the author's machine; CI has no secrets and only contents: read"

key-files:
  created:
    - apps/desktop/src-tauri/Cargo.toml
    - apps/desktop/src-tauri/Cargo.lock
    - apps/desktop/src-tauri/build.rs
    - apps/desktop/src-tauri/tauri.conf.json
    - apps/desktop/src-tauri/capabilities/default.json
    - apps/desktop/src-tauri/src/main.rs
    - apps/desktop/src-tauri/src/lib.rs
    - apps/desktop/src-tauri/app-icon.svg
    - apps/desktop/src-tauri/icons/
    - apps/desktop/src/platform/tauri.ts
    - apps/desktop/src/platform/tauri.test.ts
    - apps/desktop/src/config.test.ts
    - apps/server/src/http/cors.ts
    - apps/server/test/cors.test.ts
    - .github/workflows/ci.yml
  modified:
    - apps/desktop/package.json
    - apps/desktop/src/platform/types.ts
    - apps/desktop/src/platform/browser.ts
    - apps/desktop/src/platform/browser.test.ts
    - apps/desktop/src/platform/index.ts
    - apps/server/src/http/app.ts

key-decisions:
  - "useHttpsScheme left unset: the installed app's origin is http://tauri.localhost, which is the only CORS origin the Worker allows"
  - "sameOriginWsBase() lives in browser.ts and is reused by tauriPlatform in dev, so both platforms build ws:// / wss:// the same way"
  - "PLAT-06 left Pending in REQUIREMENTS.md: it is a constraint on all visible text and plans 01-04..01-11 still add screens; ACCS-04 and PLAT-03 are proven end to end and marked complete"

patterns-established:
  - "Rust IPC surface = narrow #[tauri::command] functions with a fixed SERVICE constant; no Tauri plugins in Phase 1"
  - "Config drift tests: config.test.ts reads tauri.conf.json and the capability file and checks them against config.ts"

requirements-completed: [ACCS-04, PLAT-03]

duration: 25min
completed: 2026-12-17
---

# Phase 1 Plan 03: Esqueleto publicado — app instalado e web no mesmo servidor no ar Summary

**App Tauri 2 "Mesa de RPG" (NSIS por usuário, CSP restrito ao próprio Worker) guarda o token do aparelho no Gerenciador de Credenciais do Windows e cria mesas no Worker publicado em https://rpgmesa.bsineleck.workers.dev, que só aceita CORS de http://tauri.localhost; o CI testa tudo no Linux e gera o instalador no Windows.**

## Performance

- **Duration:** ~25 min de execução (Tasks 1-2, 21:54Z-22:15Z em 2026-12-16); relógio total ~3h30 incluindo a espera do checkpoint humano (retomado em 2026-12-17T01:24Z)
- **Started:** 2026-12-16T21:54Z
- **Completed:** 2026-12-17T01:30Z
- **Tasks:** 3/3 (Task 3 = ações da autora)
- **Files modified:** 72 no diff (inclui ~50 ícones gerados e o Cargo.lock)

## Accomplishments

- Casca Tauri 2 com três comandos Rust (`token_get`, `token_set`, `token_clear`) sobre `keyring` 4.2.0, serviço `dev.bea.rpgproject`, conta `device-token@HOST`; `token_get` devolve `None` quando não há entrada e `token_clear` aceita entrada ausente.
- `tauri.conf.json`: identidade `dev.bea.rpgproject` / "Mesa de RPG" (D-26), CSP com `connect-src` limitado a `'self' ipc: http://ipc.localhost https://rpgmesa.bsineleck.workers.dev wss://rpgmesa.bsineleck.workers.dev`, `dangerousDisableAssetCspModification: ["style-src"]`, só o alvo `nsis`, `installMode: currentUser`, idioma `PortugueseBR` (aceito pelo bundler, sem precisar de fallback A4). Capacidade única `core:default`.
- `tauriPlatform` com `apiBase`/`serverHost`/`wsBase` que ficam same-origin no `tauri dev` (proxy do Vite) e apontam para `PRODUCTION_SERVER_URL` no build; `platform` escolhe por `isTauri()`.
- CORS do Worker só para `http://tauri.localhost`, montado antes do gate de autenticação.
- CI (`CI`): job `check` (npm ci, check:pins, typecheck, lint, build, vitest) no ubuntu-latest e job `windows-installer` que sobe `mesa-de-rpg-windows-nsis`; sem nenhum segredo (D-28).
- Autora (Task 3): repositório público criado e push feito (D-27), `wrangler login` + `npm run deploy` (D-28), mesa criada na web e mantida após recarregar, app instalado pelo instalador NSIS, mesa criada, app fechado e reaberto com a mesma mesa e a mesma identidade.

## Task Commits

1. **Task 1 (tracer): App Tauri de produção cria uma mesa com o token no cofre do Windows** - `11eb577` (feat)
2. **Task 2: CI que testa tudo e gera o instalador do Windows** - `8167923` (chore)
3. **Task 3: A autora publica o repositório, faz o deploy e instala o app** - checkpoint:human-action; posição registrada em `1f8fba3` (docs); sem código

**Plan metadata:** commit final `docs(01-03)` com este SUMMARY, STATE.md, ROADMAP.md e REQUIREMENTS.md.

## Publicado

- **Worker:** https://rpgmesa.bsineleck.workers.dev
- **Repositório:** https://github.com/Beawnk/RPGProject (público, confirmado com `gh repo view`: `visibility: PUBLIC`)
- **CI:** https://github.com/Beawnk/RPGProject/actions/runs/49928307448 — completed/success em 4m47s, no commit `docs(01-03): record Task 3 checkpoint position`

## Verification

Tasks 1-2 (antes do checkpoint): `npx vitest run --project desktop config`, `npx vitest run --project server cors`, `cargo check`, `npm run typecheck`, `npm run lint` verdes; `tauri build` local saiu com 0 e gerou `apps/desktop/src-tauri/target/release/bundle/nsis/Mesa de RPG_0.1.0_x64-setup.exe` (2,37 MiB).

Task 3 (checagens só de leitura, rodadas em 2026-12-17 após a resposta da autora):

- `curl https://rpgmesa.bsineleck.workers.dev/api/health` → `{"ok":true}`
- `curl https://rpgmesa.bsineleck.workers.dev/` contém `lang="pt-BR"` e `Mesa de RPG`
- `OPTIONS /api/devices` com `Origin: http://tauri.localhost` → `204`, `Access-Control-Allow-Origin: http://tauri.localhost`, `Access-Control-Allow-Headers: Authorization,Content-Type`, `Access-Control-Allow-Methods: GET,POST,PATCH,DELETE,OPTIONS`, `Max-Age: 600`
- `OPTIONS /api/devices` com `Origin: https://evil.example` → `204` sem `Access-Control-Allow-Origin` (T-03-02 confirmado no servidor publicado, não só no teste)
- `gh run list` → run 49928307448 completed/success
- `git ls-files | grep -cE '(^|/)\.env|\.dev\.vars'` → 0 (T-03-06: nada de segredo rastreado no repositório público)
- Autora confirmou os passos 4 (web mantém a mesa ao recarregar) e 6 (app instalado volta com a mesma mesa e o mesmo nome): "Feito, não deu nenhum problema".

## Distribuição: o que o antivírus mostrou

- **Kaspersky:** nada. Nenhum bloqueio nem pedido de permissão no `tauri build` local, no `wrangler login` (callback em localhost), na instalação pelo NSIS nem no primeiro uso de rede do app.
- **SmartScreen:** nenhum aviso relatado na instalação.
- **Ressalva:** isso vale para a máquina da própria autora, onde o build foi feito localmente (o instalador não carregou Mark-of-the-Web de um download do navegador, se ela usou o gerado em `target/`) e onde o Kaspersky já pode ter as pastas do projeto como confiáveis. Nas máquinas dos amigos, baixando de um link, o "O Windows protegeu o computador" e o Kaspersky ainda podem aparecer. O guia de instalação com prints continua planejado para a Fase 3 (ensaio de instalação com amigos, junto com o updater).

## Decisions Made

Ver `key-decisions` no frontmatter. Nenhuma decisão nova de arquitetura: os pins, o identificador, o CSP e a forma do CI seguiram o plano e o 01-DEPENDENCIES.md.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] Testes do `tauriPlatform` e do `wsBase` do navegador**
- **Found during:** Task 1
- **Issue:** o plano previa `config.test.ts` e `cors.test.ts`, mas nada testava que o token passa pelo `invoke` com a conta que inclui o host (T-03-04) nem o novo `wsBase()`.
- **Fix:** `apps/desktop/src/platform/tauri.test.ts` (mock de `@tauri-apps/api/core`: `token_get`/`token_set`/`token_clear` com `device-token@HOST`, same-origin no dev) e um caso de `wsBase` em `browser.test.ts`. Arquivos fora do `files_modified` do plano.
- **Commit:** 11eb577

**2. [Rule 3 - Blocking, pequeno] `sameOriginWsBase()` exportado de `browser.ts`**
- **Issue:** `tauriPlatform` no dev precisa do mesmo `ws://`/`wss://` + host do navegador; duplicar a regra abriria espaço para divergência.
- **Fix:** função exportada de `browser.ts` e reutilizada em `tauri.ts`.
- **Commit:** 11eb577

### Notas (não são desvios de comportamento)

- `tauri icon` gerou também os ícones de Android e iOS (saída padrão do CLI a partir do `app-icon.svg`, que o CLI aceitou sem precisar do PNG de fallback). Ficaram commitados; servem para o mobile depois e não entram no instalador do Windows.
- O human-check da Task 1 (`tauri dev` + `cmdkey /list`) foi coberto pelo teste mais forte da Task 3: o app **instalado** (build de produção) reabriu com a mesma identidade. O `cmdkey` era opcional e não foi relatado.
- **PLAT-06 não foi marcado como completo** apesar de estar no `requirements` do plano: é uma restrição sobre todo texto visível e os planos 01-04 a 01-11 ainda criam telas. ACCS-04 e PLAT-03 foram marcados porque a definição de cada um está provada de ponta a ponta no servidor publicado.

---

**Total deviations:** 2 auto-fixed (1 missing critical, 1 blocking pequeno)
**Impact on plan:** nenhum aumento de escopo; só testes e um helper compartilhado.

## Authentication Gates

- Task 3 era um `checkpoint:human-action` por desenho (D-27, D-28): push do repositório público, `wrangler login` e `npm run deploy` são ações da autora. Concluído por ela sem problemas.

## Issues Encountered

None.

## User Setup Required

None além do que a autora já fez (login no Wrangler fica salvo na máquina dela; próximos deploys são só `npm run deploy`).

## Next Phase Readiness

- 01-04 (convite por código) pode usar o servidor publicado e o app instalado como alvo real; `wsBase()` já existe para o 01-06 (tempo real).
- Para atualizar o app instalado da autora antes da Fase 3 (sem updater), é preciso reinstalar pelo artefato novo do CI.
- Bloqueio da STATE "Kaspersky pode barrar o exe novo" não se confirmou na máquina da autora; o de máquinas dos amigos (Fase 3) continua.

## Self-Check: PASSED

- FOUND: apps/desktop/src-tauri/src/lib.rs, apps/desktop/src-tauri/tauri.conf.json, apps/desktop/src/platform/tauri.ts, apps/server/src/http/cors.ts, .github/workflows/ci.yml
- FOUND commits: 11eb577, 8167923, 1f8fba3
