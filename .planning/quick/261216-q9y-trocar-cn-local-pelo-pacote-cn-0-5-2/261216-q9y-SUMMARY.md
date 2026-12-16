---
phase: quick-261216-q9y
plan: 01
status: complete
subsystem: desktop-ui
tags: [shadcn, dependencies, tailwind, cn]
requires: [01-02 web SPA skeleton (15 shadcn components)]
provides: [cn 0.5.2 as the class-merge helper for apps/desktop]
affects: [apps/desktop/src/components/ui, future shadcn add output]
tech-stack:
  added: [cn 0.5.2]
  removed: [clsx 2.1.1 (direct), tailwind-merge 3.7.3]
  patterns: [shadcn components import cn from the "cn" package, same as the new-york-v4 registry]
key-files:
  created:
    - apps/desktop/src/components/class-merge.test.tsx
  modified:
    - apps/desktop/package.json
    - package-lock.json
    - apps/desktop/src/components/ui/*.tsx (15 files, import line only)
    - .planning/phases/01-mesa-ao-vivo/01-DEPENDENCIES.md
  deleted:
    - apps/desktop/src/lib/utils.ts
decisions:
  - "D-29: cn 0.5.2 (exact) replaces the local cn() helper over clsx + tailwind-merge; approved by the author on 2026-12-16"
  - "components.json keeps aliases.utils = @/lib/utils: the shadcn 4.24.1 CLI requires every alias to resolve through tsconfig paths, not that the file exists"
metrics:
  duration: ~6 min
  completed: 2026-12-16
estimate:
  tokens: 25000
  tasks: 3
actuals:
  tokens: 3200
  tasks: 3
  commits: 3
---

# Quick 261216-q9y Plan 01: trocar o cn local pelo pacote cn 0.5.2 Summary

Os 15 componentes shadcn do apps/desktop agora importam `cn` do pacote npm `cn` 0.5.2 (pin exato, aprovado pela autora em 2026-12-16), o helper local `src/lib/utils.ts` foi apagado e clsx/tailwind-merge saíram das dependências diretas, com um teste de render provando que o override `className="h-11"` continua vencendo o `h-9` do Input.

## Tasks

| Task | Nome | Commit | Arquivos |
|------|------|--------|----------|
| 1 | Tracer: instalar cn@0.5.2 e passar o Input por ele | ce8b4d6 | apps/desktop/package.json, package-lock.json, ui/input.tsx, components/class-merge.test.tsx |
| 2 | Os outros 14 componentes, apagar o helper, tirar clsx e tailwind-merge | a0e25e9 | 14 arquivos em ui/, src/lib/utils.ts (apagado), apps/desktop/package.json, package-lock.json |
| 3 | Registrar a troca no 01-DEPENDENCIES.md e rodar o gate completo | d4d760f | .planning/phases/01-mesa-ao-vivo/01-DEPENDENCIES.md |

## Precondição (`npm view`, Task 1)

`npm view cn@0.5.2 name version license repository.url dependencies scripts --json`: name `cn`, version `0.5.2`, license `MIT`, repository `git+https://github.com/shadcn-ui/cn.git`, **sem** campo `dependencies`, scripts só `build` e `compile-tables` (nenhum preinstall/install/postinstall). `npm view cn time`: `0.5.2` publicado em 2026-11-02T08:02:09Z. Bate com o que a autora aprovou; instalação seguiu.

Do lockfile: o pacote declara `engines.node >=22` (a máquina roda Node 26.15.0) e um `bin` `cn` (CLI do próprio pacote; não é script de instalação, não roda sozinho).

## Verificação

- Teste de caracterização `class-merge.test.tsx`: 1 caso passou contra o helper local (baseline) antes da troca; 3 casos passam depois (override h-11 no Input, classe posterior do mesmo grupo vence, valores falsy descartados).
- Gate completo da raiz, códigos de saída conferidos sem pipe: `check:pins` 0 (4 manifests), `typecheck` 0, `lint` 0, `npx vitest run` 0 (8 arquivos, **58 testes**), `npm run build` 0. Projeto desktop sozinho: 30 testes.
- `package.json` da raiz idêntico (sha1 igual antes e depois de cada comando npm); `components.json` sem diff.
- Lockfile: `node_modules/cn` 0.5.2; `node_modules/tailwind-merge` sumiu; `node_modules/clsx` continua (dependência do class-variance-authority).
- O build mostra o aviso do Vite de chunk acima de 500 kB (bundle num chunk só, sem code-splitting). Não foi comparado com o build anterior à troca; é só um aviso e não reprova o build.

## `npx shadcn@4.24.1 info` (Task 3)

Rodou a partir de apps/desktop sem erro e sem "Could not resolve the following aliases". Bloco Aliases: `utils @/lib/utils`, `lib @/lib`, `hooks @/hooks` (resolvidos para `src/lib/utils`, `src/lib`, `src/hooks`, mesmo sem os arquivos/pastas existirem). Os 15 componentes aparecem em "Installed Components".

## Por que o components.json ficou igual

A CLI do shadcn 4.24.1 resolve todo alias (components, ui, lib, hooks, utils) pelos paths do tsconfig e falha com "Could not resolve the following aliases" se um não resolver; trocar `aliases.utils` pelo `cn` puro ou tirar a chave quebraria `shadcn add/view/info`. O alias atual continua resolvendo com o arquivo apagado, e os itens do registry v4 já importam o `cn` puro, que o transform do `add` não reescreve. Então um `shadcn add` futuro já sai importando de `"cn"`.

## Importadores achados na releitura do Task 2

Nenhum. Fora de node_modules/.planning, o único importador de clsx/tailwind-merge era `src/lib/utils.ts` e o único uso do caminho `@/lib/utils` fora dos componentes é o alias do `components.json` (esperado).

## Decisão do STATE.md superada

A linha de decisão "01-02: shadcn components pulled with 'shadcn view' and rewritten (registry declares unapproved npm package 'cn')" foi superada por esta quick task: o `cn` agora está aprovado e instalado, e os componentes importam dele como no registry. O orquestrador pode atualizar a linha.

## Deviations from Plan

**1. [Protocolo] Gate do tracer sem checkpoint interativo**
- **Onde:** depois do commit do Task 1 (tipo `tracer`).
- **O quê:** com auto mode desligado, o protocolo do executor pede um `checkpoint:human-verify` logo após o tracer. O orquestrador da quick task pediu para executar todas as tarefas, e o `<verify>` do tracer é todo automatizado; ele foi rodado de ponta a ponta (teste, tsc, build, pin, root package.json) e passou antes de seguir para o Task 2.

Fora isso, o plano foi executado como escrito. Nenhuma dependência além de `cn@0.5.2` foi instalada.

## Known Stubs

Nenhum.

## Self-Check: PASSED

- FOUND: apps/desktop/src/components/class-merge.test.tsx
- MISSING (esperado, apagado): apps/desktop/src/lib/utils.ts
- FOUND commits: ce8b4d6, a0e25e9, d4d760f
