---
created: 2026-12-28T01:07:00Z
title: Visual e detalhes a discutir antes da Fase 2.3
area: ui
severity: cosmetic
files:
  - apps/desktop/src/features/chapters/ChapterRail.tsx
  - apps/desktop/src/features/ornaments/drawings.tsx
  - apps/desktop/src/features/feed/SystemLine.tsx
  - apps/desktop/src/features/feed/MessageActions.tsx
  - apps/desktop/src/index.css
---

## Problem

Lista da autora de 2026-12-27, ao fechar o contrato de UI das Fases 2.1 e 2.3. **Ela quer discutir cada item antes de planejar a 2.3, para decidir se entra nela ou em outra fase.** Nada aqui está decidido.

Regra dela para todos: **nunca descartar o modelo antigo antes de ter certeza, e sempre comparar os dois lado a lado antes de decidir.** Fazer com a ferramenta de UI do GSD, em Opus.

### Sessão A: o que o usuário lê e usa

1. **Desligar os textos de ajuda** (ex.: "Segure uma mensagem para responder."), como opção de acessibilidade. Eles ocupam muito espaço, principalmente no celular. Pesquisar: já vêm desligados, ou vêm ligados com um aviso breve de que dá para desligar?
2. **Erros do compositor meio rosa:** verificar e dizer se é para ser assim mesmo. Já visto: `--destructive` é `--palette-danger` (`#ff7f8c`) a 82% misturado com a cor do texto, então é rosado de propósito, para ter contraste no fundo escuro. Falta decidir se um vermelho menos rosa mantém o contraste.
3. **Carregamento na aba "Sussurros" e na Conversa (OOC):** verificar a aparência. Hoje o contrato deixa a Conversa com blocos cinza (Skeleton).

### Sessão B: o trilho de sessões

4. **Rever o visual do trilho.** O livro pontudo, o número cru embaixo e a bolinha de aberta ou encerrada incomodam. Ideias da autora:
   1. **Livro fechado** no estilo do tema, maior, com o número da sessão na capa; a cor muda: laranja para aberta, cinza para encerrada.
   2. **Pergaminho aberto**, de cor clara, com o número; quem diz se está aberta é a cor de um **selo** abaixo do número.
   3. **Marca-página** que vem de cima ou do lado do trilho, com o número dentro e a cor dizendo o estado. Testar passando por cima da borda (efeito 3D) e por baixo dela (2D).
   4. **Livro aberto**, de cor clara: número na página da esquerda e marca-página na da direita, com a cor do estado.
   5. Sugestões da pesquisa de UI também valem.
   - Cuidado: a D-16 (bolinha laranja ou vazia) já vale para o trilho e para o título no celular. Se o trilho mudar, decidir se o título acompanha. O livro fechado com marca-página já é o desenho da lista vazia (D-24).

### Sessão C: enfeites e ícones

5. **Casinhas na floresta → acampamento com fogueira na floresta:** testar. Combina mais com o tema, que é aconchegante e antigo, sem ser medieval bruto.
6. **Lápis da edição → peninha de escrever**, com um brilho leve; testar também sem o brilho.
7. **Ícone de "entrou na mesa" → portinha aberta.**
8. **Ícone de enviar:** ver se faz sentido trocar por algo do tema ou se vale mais deixar assim.
9. **Procurar se ainda há algum elemento que não bate com a ideia do tema.**

### Fora do app

10. **Nome do app:** ajudar a autora a pensar num nome. Tarefa no Todoist para 2026-12-28.

## Solution

1. Primeiro planejar e executar a Fase 2.1, que não depende de nada disto. A discussão pode acontecer antes, porque só mexe em documentos.
2. Em sessão nova, com `/model` em Opus: `/gsd-discuss-phase 2.3`, para decidir o que entra na 2.3 e o que vira outra fase.
3. Depois, `/gsd-ui-phase 2.3`, uma sessão por grupo (A, B e C), cada uma com `/clear` antes: os desenhos gastam muito contexto. O contrato é a `02.1-UI-SPEC.md`, que serve às duas fases.
4. Só então `/gsd-plan-phase 2.3`.
