---
created: 2026-12-27T08:00:00Z
title: Mestre remove jogador e muda o título da mesa
area: general
files:
  - packages/core/src/seats.ts
  - apps/server/src/rooms/TableRoom.ts
  - apps/desktop/src/features/table/TableMenu.tsx
  - apps/desktop/src/features/participants/ParticipantRow.tsx
---

## Problem

Dois pedidos do amigo no teste de 2026-12-27, adotados pela autora. Conferido no mesmo dia: nenhum dos dois está em REQUIREMENTS.md nem em alguma fase do ROADMAP.md (a remoção só aparece na pesquisa inicial, PITFALLS.md e STACK.md).

## Solution

Fase sugerida: 3.1, com as contas. Vira requisito novo quando a autora confirmar a fase.

- Remover: o assento fica inativo e as mensagens antigas continuam com o nome; o servidor fecha o socket na hora e recusa as leituras seguintes. Decidir se a pessoa pode voltar com um convite e o que ela vê. O caminho do assento que mudou de aparelho (`seat_moved`) já faz quase tudo isso.
- Renomear: comando só do mestre, com atualização ao vivo do cabeçalho e de "Minhas mesas" de todos.

Ligado a isso, da auditoria de segurança (T-02-N-05, média, 02-SECURITY.md): o token do aparelho nunca expira nem pode ser cancelado, e um aparelho que perdeu o lugar pode entrar de novo na mesma mesa pelo convite do grupo, como jogador novo. Resolver com as contas da 3.1. Até lá, depois de uma recuperação suspeita, o mestre pode revogar o convite.
