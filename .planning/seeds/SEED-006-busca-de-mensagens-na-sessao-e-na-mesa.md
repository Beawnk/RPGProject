---
id: SEED-006
status: dormant
planted: 2026-12-27
planted_during: Phase 2.2 (visual padrão Estrelas), two-computer test
trigger_when: first milestone planned after v1 ships
scope: Large
---

# SEED-006: Busca de mensagens na sessão e na mesa inteira

## Why This Matters

Pedido do amigo no teste de 2026-12-27. Numa campanha longa, achar "quem disse aquilo e quando" só rolando a tela fica inviável. A autora quer bem para a frente, depois da v1, mas anotado.

## A ideia (autora e amigo)

Imitar a busca do Discord, com dois alcances: a sessão aberta ou a mesa toda, com todas as sessões. Filtros:

- quem mandou;
- texto da mensagem;
- sessão;
- data;
- o que a mensagem tem: anexo, ação, fala, dado, ficha;
- menciona alguém ou sussurra para alguém.

## When to Surface

**Trigger:** no primeiro `/gsd-new-milestone` depois da v1.

## Scope Estimate

**Large**: busca no servidor, tela de filtros e resultados, e pular até a mensagem.

## Notes

- A busca é uma saída nova do servidor: passa pelo `visibleTo`, inclusive nas contagens, e entra no teste de vazamento. Um jogador não pode descobrir que um sussurro existe pelo número de resultados.
- O pulo até uma mensagem não carregada nasce na Phase 2.1 (respostas).
- Conferir na hora se o SQLite do Durable Object oferece busca por texto (FTS5) e quanto ela gasta do limite de leituras do plano grátis.
- Anexos não existem na v1.

## Breadcrumbs

- `.planning/phases/02.2-visual-padrao-estrelas/02.2-UAT.md`
- `apps/desktop/src/features/feed/useJumpToMessage.ts`
