---
created: 2026-12-30T05:30:00Z
title: Recarregar a página troca a sessão que estava na tela
area: ui
files:
  - apps/desktop/src/store/tableSlice.ts
  - apps/desktop/src/services/prefs.ts
  - apps/desktop/src/routes/TableScreen.tsx
---

## Problem

Autora, 2026-12-30, no teste da Fase 2.1: lendo a Sessão 2 (encerrada) com a Sessão 3 aberta, recarregou a página e voltou sozinha para a Sessão 3. "acho q esse é um comportamento ruim."

Não veio da Fase 2.1. É a regra da D-13 da Fase 2 e do 02-UI-SPEC ("Ao abrir a mesa: a sessão aberta, no fim"): o app não guarda a sessão que está na tela, e recarregar conta como abrir a mesa.

## Solution

Decidido pela autora em 2026-12-30: entra na Fase 2.3 (D-48 do `02.3-CONTEXT.md`), separando os dois casos.

- Recarregar a página: volta para a sessão que estava na tela.
- Entrar pela lista "Minhas mesas": continua indo para a sessão aberta (D-13).

Para pensar no planejamento: guardar só enquanto a aba existir e a pessoa estiver na mesa (`sessionStorage`, apagado ao sair da tela); quem estava na sessão atual segue para a nova se o mestre abrir outra; e em que ponto da sessão a pessoa volta (hoje a encerrada abre no começo).
