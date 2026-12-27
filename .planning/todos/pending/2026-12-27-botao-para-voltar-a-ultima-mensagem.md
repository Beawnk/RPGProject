---
created: 2026-12-27T08:00:00Z
title: Botão para voltar à última mensagem
area: ui
files:
  - apps/desktop/src/features/feed/useFeedScroll.ts
  - apps/desktop/src/features/feed/NewMessagesButton.tsx
  - apps/desktop/src/features/feed/FeedList.tsx
  - apps/desktop/src/features/conversation/ConversationPanel.tsx
---

## Problem

Pedido do amigo no teste de 2026-12-27, adotado pela autora: depois de rolar muito para cima, na história ou na Conversa, só dá para voltar ao fim rolando. O botão "Novas mensagens" só aparece quando chega mensagem. Resolve também a sessão encerrada, que abre no começo de propósito.

## Solution

Fase sugerida: 2.1, junto com a pesquisa de UI das abas do mestre (G-02.2-8d em 02.2-UAT.md). A 02.1-UI-SPEC já põe "Voltar para a resposta" no mesmo lugar da tela, então os três botões precisam de uma ordem de prioridade.

Cuidados: `useFeedScroll` já tem `atBottom` e `jumpToEnd`. Numa sessão encerrada aberta no começo, o fim pode não estar carregado (`reachesEnd` falso): o botão precisa buscar a última página, e não só rolar.
