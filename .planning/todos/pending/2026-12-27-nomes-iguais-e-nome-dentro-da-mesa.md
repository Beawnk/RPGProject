---
created: 2026-12-27T08:00:00Z
title: Nomes iguais na mesa e trocar o nome dentro dela
area: ui
files:
  - apps/desktop/src/lib/distinctNames.ts
  - apps/desktop/src/components/SeatName.tsx
  - apps/server/src/rooms/TableRoom.ts
---

## Problem

Feedback do amigo no teste de 2026-12-27: não gostou de "Ana (1)" e "Ana (2)", que mudam também o nome de quem já estava na mesa. Ele prefere obrigar cada pessoa a usar um nome diferente, ou um "#" depois do nome, menor e apagado, na lista e nas mensagens, como o Discord antigo.

Ele também procurou, sem achar, como mudar o próprio nome dentro da mesa depois de entrar. Hoje isso só existe em "Minhas mesas", e a troca vale para todas as mesas.

## Solution

A autora ainda não decidiu. Fase sugerida: 3.1, que já redefine de onde vem o nome (ACCS-10 diz "o mesmo nome" em todas as mesas).

Opções: (a) recusar nome igual ao de alguém ativo na entrada, com a troca de nome por mesa; (b) manter nomes iguais com um "#" discreto. Recomendação: (a), porque o sussurro escolhe a pessoa pelo nome. Em qualquer uma, o número nunca pode sumir da escolha de destinatário enquanto houver nomes iguais (WR-04), e lugares inativos não contam como nome ocupado.
