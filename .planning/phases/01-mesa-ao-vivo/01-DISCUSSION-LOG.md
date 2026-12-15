# Phase 1: Mesa ao vivo - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-15
**Phase:** 01-mesa-ao-vivo
**Areas discussed:** Identidade e 1ª abertura, Feed: narração x ação, Lobby e presença, Framework (surgiu na discussão), Convite, Link e endereço da web, Histórico ao abrir a mesa, Limites da mesa

---

## Identidade e 1ª abertura

| Pergunta | Opções | Escolha |
|----------|--------|---------|
| Nome por aparelho ou por mesa? | Um por aparelho / Um por mesa / Por aparelho com apelido por mesa | Outro: nome padrão por aparelho + nome da personagem por campanha |
| Várias mesas já na Fase 1? | Sim / Uma mesa só | Sim |
| Identidade no navegador? | localStorage / Cookie httpOnly / Você decide | Você decide |
| Primeira coisa na 1ª abertura? | Nome e depois criar/entrar / Código primeiro | Outro: pesquisar UI e UX desse tipo de app antes |

**Notes:** o nome da personagem só aparece com a ficha (Fase 4). O fluxo da primeira abertura vai para o `/gsd-ui-phase 1`.

---

## Feed: narração x ação

| Pergunta | Opções | Escolha |
|----------|--------|---------|
| Nome da personagem antes da ficha? | Campo ao entrar / Só o nome do jogador | Só o nome do jogador |
| Ação e fala: um tipo ou dois? | Dois tipos / Um tipo | Dois tipos |
| Mestre fala como NPC? | Só narração / Narração + NPC com nome livre | Só narração |
| Formatação? | Texto puro / Markdown simples | Texto puro com quebra de linha |

---

## Lobby e presença

| Pergunta | Opções | Escolha |
|----------|--------|---------|
| Reabrir o app abre onde? | Última mesa / Lista de mesas | Outro: última mesa na v1; depois, opção nas configurações para abrir na lista |
| O que é "online"? | Mesa aberta e conectada / App aberto em qualquer tela | Mesa aberta e conectada |
| Lista mostra offline? | Todos com offline esmaecido / Só online | Todos, offline esmaecido |
| Entrar/sair no feed? | Só a primeira entrada / Nada / Toda conexão | Só a primeira entrada |

---

## Framework (surgiu na pergunta Pinia 3 vs 4)

A autora não lembrava de ter aprovado Vue e preferiu React. O histórico mostrou que "Vue" entrou no init (`7dbfd5a`) marcado como "decisão da autora" sem comparação com React.

| Pergunta | Opções | Escolha |
|----------|--------|---------|
| Framework do frontend | React + Zustand / Manter Vue + Pinia 4 / React, comparar estado | React, comparar opções de estado |
| Estado (1ª rodada) | Zustand / Redux Toolkit / Context + useReducer | Outro: comparar mais Redux com Zustand |
| Estado (2ª rodada, com tabela e código) | Redux Toolkit / Zustand | Redux Toolkit |

**Notes:** na comparação detalhada, a vantagem "acesso fora do React" do Zustand se mostrou empatada (`store.dispatch` no RTK); a recomendação mudou para Redux Toolkit por DevTools com log de eventos, estrutura que obriga o store fino e peso em vagas.

---

## Convite

| Pergunta | Opções | Escolha |
|----------|--------|---------|
| Formato do código | 6 caracteres `K7M-3QX` / Palavras | 6 caracteres |
| Validade padrão | 7 dias / 24 horas / Mestre escolhe | 7 dias |
| Usos | Um código para o grupo / Um por pessoa / Grupo com limite | Um código para o grupo |

---

## Link, endereço e histórico

| Pergunta | Opções | Escolha |
|----------|--------|---------|
| Link na Fase 1 | Abre a web com código preenchido / Só código | Abre a web com código preenchido |
| Endereço | Subdomínio grátis Cloudflare / Domínio próprio | Subdomínio grátis |
| Histórico ao abrir | Tudo / Últimas 100 | Tudo, por enquanto |

---

## Limites da mesa

| Pergunta | Opções | Escolha |
|----------|--------|---------|
| Jogadores | Até 6 + mestre / Até 8 / Sem limite | Até 6 + mestre |
| Mestres | Um só / Comestre | Um só |
| Tamanho da mensagem | 5.000 / 2.000 / Você decide | Outro: analisar o tamanho médio das narrações nas sessões do vault RPG |

**Notes:** análise de 21 sessões com a skill `mestre` (909 textos do mestre): mediana 921, p90 2.436, p95 3.095, p99 5.040, máximo 9.108 caracteres. Limite fixado em 8.000 (corta 0,2%).

## Linguagem e estilo (pedido da autora depois do CONTEXT)

A autora discordou de JavaScript e SCSS, que vinham da regra global dela. Comparação apresentada: JS × JSDoc `@ts-check` × TypeScript; SCSS em CSS Modules × CSS puro moderno × Tailwind × CSS-in-JS. Também pediu, só para saber, Tauri × Electron × Wails × React Native × Flutter (Tauri mantido, sem mudança).

| Pergunta | Opções | Escolha |
|----------|--------|---------|
| Linguagem | TypeScript / JS + JSDoc / JS puro | TypeScript |
| Estilo | SCSS em CSS Modules (recomendado) / CSS puro moderno / Tailwind | Tailwind |

---

## Claude's Discretion

- Armazenamento da identidade no navegador
- Onde o mestre vê e revoga o convite
- Web servida pelo Pages ou pelo Worker

## Deferred Ideas

- Opção de reabrir na lista de mesas
- Nome da personagem no feed (Fase 4)
- Fala de NPC com nome (Fase 6)
- Markdown nas mensagens
- Comestre / transferir mestre
- Domínio próprio
