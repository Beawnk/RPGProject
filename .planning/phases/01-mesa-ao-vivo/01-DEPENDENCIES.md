# Fase 1 — Dependências aprovadas (D-29) e endereço do servidor

**Aprovado pela autora em 2026-12-16** (plan 01-01, Task 1, checkpoint `blocking-human`).
Resposta: "aprovado, bsineleck.workers.dev (Hono 5.0.0)".

- Regra das versões: **cooldown** (versão mais nova da linha aprovada publicada há pelo menos 7 dias; corte 2026-12-08).
- Hono: **5.0.0** (opção A, respeita o cooldown; 5.0.3 era mais nova mas tinha menos de 7 dias).
- Toda dependência npm fica com versão exata (`.npmrc` `save-exact=true`), exceto `typescript` com `~6.0.3` (não pode subir para 7.x). `npm run check:pins` garante isso.
- Qualquer pacote fora desta lista precisa de nova aprovação da autora antes de instalar.

## Servidor (D-21, D-26)

| Item | Valor |
|------|-------|
| Subdomínio workers.dev da conta | `bsineleck` |
| Nome do Worker | `rpgmesa` |
| URL do servidor (produção) | **`https://rpgmesa.bsineleck.workers.dev`** |
| WebSocket (produção) | `wss://rpgmesa.bsineleck.workers.dev` |

Essa URL é o `PRODUCTION_SERVER_URL` do app (plan 01-02, ponto único de configuração D-21), entra no CSP do `tauri.conf.json` (plan 01-03) e nos links de convite.

## Tabela aprovada

### npm — instaladas no plan 01-01 (instalação única)

| Pacote | Versão | Workspace | Tipo |
|--------|--------|-----------|------|
| typescript | ~6.0.3 | root | npm (dev) |
| vitest | 5.1.2 | root | npm (dev) |
| eslint | 10.16.0 | root | npm (dev) |
| @eslint/js | 10.0.1 | root | npm (dev) |
| typescript-eslint | 8.75.0 | root | npm (dev) |
| globals | 17.15.0 | root | npm (dev) |
| prettier | 3.10.2 | root | npm (dev) |
| zod | 4.6.7 | packages/core | npm (prod) |
| hono | 5.0.0 | apps/server | npm (prod) |
| wrangler | 4.172.1 | apps/server | npm (dev) |
| @cloudflare/vitest-plugin | 1.11.1 | apps/server | npm (dev) |
| react | 19.3.1 | apps/desktop | npm (prod) |
| react-dom | 19.3.1 | apps/desktop | npm (prod) |
| @reduxjs/toolkit | 2.16.0 | apps/desktop | npm (prod) |
| react-redux | 9.3.1 | apps/desktop | npm (prod) |
| react-router | 8.5.3 | apps/desktop | npm (prod) |
| partysocket | 1.3.0 | apps/desktop | npm (prod) |
| @tauri-apps/api | 2.13.0 | apps/desktop | npm (prod) |
| vite | 8.4.2 | apps/desktop | npm (dev) |
| @vitejs/plugin-react | 6.3.1 | apps/desktop | npm (dev) |
| tailwindcss | 4.3.5 | apps/desktop | npm (dev) |
| @tailwindcss/vite | 4.3.5 | apps/desktop | npm (dev) |
| @tauri-apps/cli | 2.13.0 | apps/desktop | npm (dev) |
| @types/react | 19.3.3 | apps/desktop | npm (dev) |
| @types/react-dom | 19.3.0 | apps/desktop | npm (dev) |
| @types/node | 26.6.11 | apps/desktop | npm (dev) |
| eslint-plugin-react-hooks | 7.1.1 | apps/desktop | npm (dev) |
| eslint-plugin-react-refresh | 0.5.8 | apps/desktop | npm (dev) |
| @testing-library/react | 16.3.3 | apps/desktop | npm (dev) |
| @testing-library/dom | 10.4.2 | apps/desktop | npm (dev) |
| @testing-library/user-event | 14.6.14 | apps/desktop | npm (dev) |
| @testing-library/jest-dom | 8.0.0 | apps/desktop | npm (dev) |
| jsdom | 31.0.1 | apps/desktop | npm (dev) |

Compatibilidade conferida antes da aprovação: `@cloudflare/vitest-plugin` 1.11.1 e `wrangler` 4.172.1 usam o mesmo `miniflare` 5.20261207.1; o plugin aceita `vitest` 5; `typescript-eslint` 8.75.0 aceita `typescript` <6.1.0.

### npm — instaladas em planos seguintes (não instalar antes)

| Pacote | Versão | Workspace | Tipo | Quem instala |
|--------|--------|-----------|------|--------------|
| shadcn (CLI, via `npx shadcn@4.24.1`, não salvo) | 4.24.1 | — | ferramenta | plan 01-02 |
| radix-ui | 1.8.4 | apps/desktop | npm (prod) | plan 01-02 (shadcn) |
| lucide-react | 1.89.0 | apps/desktop | npm (prod) | plan 01-02 (shadcn) |
| class-variance-authority | 0.7.1 | apps/desktop | npm (prod) | plan 01-02 (shadcn) |
| clsx | 2.1.1 | apps/desktop | npm (prod) | plan 01-02 (shadcn); removido em 2026-12-16 (quick 261216-q9y) |
| tailwind-merge | 3.7.3 | apps/desktop | npm (prod) | plan 01-02 (shadcn); removido em 2026-12-16 (quick 261216-q9y) |
| tw-animate-css | 1.4.0 | apps/desktop | npm (prod) | plan 01-02 (shadcn) |

O `shadcn init/add` tende a instalar as versões mais novas: o plan 01-02 confere e fixa nas versões acima.

### npm — troca aprovada depois (quick 261216-q9y)

| Pacote | Versão | Workspace | Tipo | Mudança |
|--------|--------|-----------|------|---------|
| cn | 0.5.2 | apps/desktop | npm (prod) | adicionado, aprovado pela autora em 2026-12-16 |
| clsx | 2.1.1 | apps/desktop | npm (prod) | removido como dependência direta (continua só como dependência do class-variance-authority) |
| tailwind-merge | 3.7.3 | apps/desktop | npm (prod) | removido |

O `cn` substitui clsx + tailwind-merge (mesma função `cn()`): repositório shadcn-ui/cn, licença MIT, sem dependências, publicado em 2026-11-02, então passa o cooldown de 7 dias do D-29. É o pacote que os componentes new-york-v4 do shadcn 4.24.1 importam, então um `shadcn add` futuro não precisa mais reescrever o import. O `components.json` mantém `aliases.utils` porque a CLI do shadcn exige que todo alias resolva pelos paths do tsconfig (ela não precisa que o arquivo exista).

### Crates (apps/desktop/src-tauri) — plan 01-03

| Crate | Versão | Tipo |
|-------|--------|------|
| tauri | 2.13.0 | crate (prod) |
| tauri-build | 2.8.0 | crate (build) |
| keyring | 4.2.0 | crate (prod) |
| serde (feature `derive`) | 1.0.230 | crate (prod) |
| serde_json | 1.0.157 | crate (prod) |

`tauri` 2.13.0 tem o mesmo minor do `@tauri-apps/cli` 2.13.0 e é ≥ 2.11.1 (CVE-2026-42184).

### GitHub Actions (CI) — plan 01-03

| Action | Tag | Tipo |
|--------|-----|------|
| actions/checkout | v7 | action |
| actions/setup-node | v7 | action |
| actions/upload-artifact | v7 | action |

## Deixadas de fora de propósito

`jose` (token opaco no lugar de JWT), `@hono/zod-validator`, `@cloudflare/workers-types` (usa a saída de `wrangler types`), qualquer plugin do Tauri (nenhum na Fase 1).

## Avisos do Kaspersky (já comunicados à autora)

- `npm install`: `workerd.exe` e `esbuild.exe` (postinstall), binários nativos do Rolldown, oxide e Tauri CLI.
- Testes do servidor e `wrangler dev`: `workerd.exe` escutando em `127.0.0.1:8787`.
- `cargo build` / `tauri build`: exe novo sem assinatura em `apps/desktop/src-tauri/target`; o primeiro `tauri build` baixa o NSIS.
- `wrangler login`: callback OAuth em localhost.
- App instalado: rede para `rpgmesa.bsineleck.workers.dev`.
- Sugestão: marcar `S:\Documentos\Code\RPGProject\node_modules` e `S:\Documentos\Code\RPGProject\apps\desktop\src-tauri\target` como confiáveis no Kaspersky, sem desligar o antivírus.
