---
created: 2026-12-30T07:00:00Z
title: Responder e copiar um bloco específico da mensagem
area: ui
files:
  - packages/core/src
  - apps/server/src/rooms/TableRoom.ts
  - apps/desktop/src/features/reply
  - apps/desktop/src/features/feed/MessageMenu.tsx
---

## Problem

Pedido de um amigo no teste de 2026-12-30, com a concordância da autora: hoje só dá para responder à mensagem inteira de um jogador, e seria bom responder a um bloco dela. No celular, ela também quer copiar um bloco só ("Copiar texto" copia tudo).

Não é defeito da Fase 2.1: nenhum requisito dela previa isso.

## Solution

**Fase 2.4** (autora, 2026-12-30), entre a 2.3 e a 3. Responder a um bloco mexe no formato da resposta (hoje `reply_to_seq` guarda só a mensagem), numa migração nova no servidor (a v5 está congelada), no teste de vazamento, no trecho, no pulo e no menu. Copiar um bloco muda só a tela, mas usa o mesmo jeito de escolher o bloco. Vale decidir antes da Fase 3, porque a rolagem de dados também vai ser um bloco.
