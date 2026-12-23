---
id: SEED-003
status: dormant
planted: 2026-12-23
planted_during: Phase 2 (feed completo e segredos por assento), after 02-11
trigger_when: first milestone planned after v2 ships (not v1, not v2)
scope: Small
---

# SEED-003: Avisar quem está editando quando a próxima sessão abre por cima da atual

## Why This Matters

Se o mestre abre a próxima sessão sem encerrar a atual, todos vão para a sessão nova (D-13). Quem estava no meio de uma edição deixa de ver a caixa com o que digitou. O texto continua naquela mensagem, na sessão antiga, mas só na memória: fechar o app apaga, e nada na tela diz onde ele ficou.

Com "Encerrar sessão" isso não acontece: o texto fica na tela, só para leitura, até a próxima sessão abrir.

## Decision

Em 2026-12-23 a autora decidiu deixar o comportamento como está e fazer o aviso só depois da v2. O caso é raro, e o aviso é mais um estado de tela para desenhar e testar.

## When to Surface

**Trigger:** no `/gsd-new-milestone` que vier depois da v2 pronta. Se esta seed aparecer ao planejar a v2, deixar dormente.

## Scope Estimate

**Small**: um aviso no cliente, sem mudança no servidor. O desenho (texto, lugar, atalho de volta para a mensagem) ainda não foi decidido.

## Breadcrumbs

- `.planning/phases/02-feed-completo-e-segredos-por-assento/02-11-SUMMARY.md` §Known Limits
- `.planning/phases/02-feed-completo-e-segredos-por-assento/02-CONTEXT.md` D-13
- `apps/desktop/src/features/edit/EditBox.tsx`, `apps/desktop/src/store/composerSlice.ts` (`refusedRevision`)
