---
created: 2026-12-30T11:00:00Z
title: A lista salta quando mensagens antigas entram durante o arraste da barra
area: ui
files:
  - apps/desktop/src/features/feed/useFeedPaging.ts
  - apps/server/src/rooms/TableRoom.ts
  - packages/core/src/events.ts
---

## Problem

**Fase 2.4** (autora, 2026-12-30). Achado ao estudar a G-02.1-5, mas não é o defeito que ela gravou (aquele era de camadas e se resolve na 2.1). A lista abre com 50 mensagens, e a barra representa só elas. Quando uma página antiga entra com a barra presa, ela muda de tamanho debaixo do ponteiro: a lista anda para o lugar errado e, às vezes, o navegador a leva de volta ao alto e isso se repete até o começo da sessão.

Medido no Edge 159, sem janela, numa página de teste com 400 mensagens: 18 arrastes como hoje, 2 com saltos em cadeia e os outros com um deslocamento.

## Solution

A autora recusou parar a lista enquanto a barra está presa: a lista acompanha a barra o tempo todo. O que funcionou na página de teste (15 arrastes, nenhum salto): **a barra representa a sessão inteira desde o começo**. A lista reserva a altura do que falta, com linhas de carregando, e o app busca o resto logo depois de abrir, sem esperar a pessoa chegar ao alto.

A decidir no plano:
- O servidor precisa dizer quantas mensagens faltam. **Só as visíveis para aquela pessoa**: contar as escondidas revelaria um sussurro (T-02-08-01).
- O limite de 60 leituras por minuto por aparelho: 2.000 mensagens são 40 páginas de 50.
- O peso de milhares de mensagens na tela: na página de teste, 2.000 carregaram em cerca de 4 s, com mensagens mais leves que as do app.
