# Phase 2: Feed completo e segredos por assento - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-17
**Phase:** 2-feed-completo-e-segredos-por-assento
**Areas discussed:** Sussurro, OOC e edição, Capítulos, Recuperar assento

---

## Sussurro

| Option | Description | Selected |
|--------|-------------|----------|
| Mestre e jogador | Mestre sussurra para jogador; jogador só para o mestre; jogador com jogador não | (primeira escolha) |
| Só o mestre inicia | Só o mestre manda; jogador responde dentro da conversa | |
| Qualquer um | Jogador sussurra para jogador também | ✓ (revisto) |

**User's choice:** primeiro "Mestre e jogador"; depois a autora mudou para "qualquer um, mas o mestre sempre pode ler essas mensagens", para conversa privada entre duas ou mais personagens.

| Option | Description | Selected |
|--------|-------------|----------|
| Um ou vários | Mestre marca um ou mais jogadores; resolve grupo dividido | ✓ |
| Só um jogador | Exatamente o requisito | |

| Option | Description | Selected |
|--------|-------------|----------|
| Destino | Qualquer tipo pode ser sussurrado ("para: Todos / só Fulano") | ✓ |
| Tipo próprio | "Sussurro" como quarto tipo de mensagem | |

| Option | Description | Selected |
|--------|-------------|----------|
| Tudo bem | Buracos no `seq` só nas ferramentas de desenvolvedor, nunca o conteúdo | ✓ |
| Esconder também | Numeração separada por público | |

**Notes:** Claude decidiu que, num sussurro para vários, quem recebe vê para quem mais foi, e que a caixa avisa "o mestre também vê" quando quem escreve é jogador.

---

## OOC e edição

| Option | Description | Selected |
|--------|-------------|----------|
| Modo da caixa | Quarta opção no seletor, mesmo feed com visual discreto | |
| Aba ou painel separado | Canal "mesa" ao lado do feed, como o off-topic do Discord | ✓ |

| Option | Description | Selected |
|--------|-------------|----------|
| UI-SPEC decide | `/gsd-ui-phase 2` pesquisa e define o layout; regra: painel mostra OOC novo | ✓ |
| Lado a lado | Feed e painel juntos em tela larga | |
| Aba | Troca entre "História" e "Mesa" | |

| Option | Description | Selected |
|--------|-------------|----------|
| Sim, mesmo "para" | Sussurro no painel OOC com as mesmas regras | ✓ |
| Não, OOC sempre público | Pergunta privada vai como sussurro no feed | |

| Option | Description | Selected |
|--------|-------------|----------|
| Só editar | O que o requisito pede; apagar fica para depois | ✓ |
| Editar e apagar | Apagar deixa "mensagem apagada" | |

| Option | Description | Selected |
|--------|-------------|----------|
| Mestre vê antes | Todos veem "editada"; só o mestre abre a versão anterior | |
| Todos veem antes | Qualquer um abre o histórico | ✓ |
| Só a marca | Ninguém vê a versão anterior | |

| Option | Description | Selected |
|--------|-------------|----------|
| Sem prazo | Corrigir dias depois no assíncrono | ✓ |
| Até alguém responder | Edita até outra pessoa postar | |
| Janela de tempo | Ex.: 15 minutos | |

**Notes:** Claude decidiu que a edição muda só o texto (tipo e destino ficam) e que o OOC fica sempre visível, sem botão para esconder.

---

## Capítulos

| Option | Description | Selected |
|--------|-------------|----------|
| Número + título opcional | "Sessão 3: O porão" | ✓ |
| Só número | "Sessão 3" | |
| Título obrigatório | Mestre sempre digita | |

| Option | Description | Selected |
|--------|-------------|----------|
| Pode postar | Mensagens "entre sessões" | |
| Só com capítulo aberto | Sem capítulo aberto, a história é só leitura (OOC livre) | ✓ |

| Option | Description | Selected |
|--------|-------------|----------|
| Um aberto; reabre o último | Abrir o próximo encerra o atual; reabre o último encerrado | ✓ |
| Um aberto; sem reabrir | Encerrou, está encerrado | |

| Option | Description | Selected |
|--------|-------------|----------|
| Últimas + anteriores ao rolar | Feed contínuo paginado | |
| Por capítulo | Abre no capítulo atual; botão carrega o anterior | |

**User's choice (texto livre):** "As mesas podem selecionar os chats por capítulos, pra não ficar tudo num chat infinito. Quando abrir um capítulo novo abre um chat novo limpo."
**Notes:** Claude resumiu (seletor, abre no capítulo aberto ou no último encerrado só leitura, sussurros no capítulo, OOC fora dos capítulos, mensagens da Fase 1 numa "Sessão 1" encerrada) e a autora confirmou: "É assim mesmo". Ela acrescentou que no futuro, como no vault, haverá saga > campanha > sessões, para guardar segredos do mestre e fichas entre sagas.

---

## Recuperar assento

| Option | Description | Selected |
|--------|-------------|----------|
| Só aquele assento | Cada mestre recupera o assento da própria mesa | |
| Todas as mesas da pessoa | Move a identidade inteira | |

**User's choice (texto livre):** "Acho que é coisa de pensar em criação de conta, não gosto da ideia de ficar preso ao aparelho."

| Option | Description | Selected |
|--------|-------------|----------|
| Perde | O assento muda de aparelho | |
| Os dois ficam | O mesmo assento em dois aparelhos | ✓ (adiado para a fase de contas) |

| Option | Description | Selected |
|--------|-------------|----------|
| Uso único, 24 h | Mesmo formato e mesma tela do convite | ✓ |
| Uso único, 7 dias | Mesmo prazo do convite do grupo | |

| Option | Description | Selected |
|--------|-------------|----------|
| Antigo vence | Assento novo fica inativo; mensagens ficam | ✓ |
| Recusa e explica | Código não funciona se o aparelho já tem assento | |

### Identidade (pergunta extra)

| Option | Description | Selected |
|--------|-------------|----------|
| A. Pessoa, vários aparelhos | Sem e-mail; "conectar outro aparelho"; mantém ACCS-03 | |
| B. Entrar com Discord | Depende do deep link da Fase 3 | |
| C. E-mail (link mágico) | Reverte ACCS-03, serviço de e-mail novo | |

**User's choice (texto livre):** "Email e senha, com possibilidade de entrar com discord e google."

| Option | Description | Selected |
|--------|-------------|----------|
| Opcional, depois | Entrar continua com nome e código; conta é opcional | |
| Obrigatória para entrar | Todo mundo cria conta antes da primeira mesa | ✓ |

| Option | Description | Selected |
|--------|-------------|----------|
| Fase própria após a 3 | Fase nova; a Fase 2 mantém o código do mestre, que move o assento | ✓ |
| Dentro da Fase 2 | Fase 2 bem maior | |
| Dentro da Fase 3 | Fase 3 já é pesada | |

**Notes:** Claude apontou antes da decisão que contas são uma capacidade nova do tamanho de uma fase, que Discord e Google dependem do deep link da Fase 3 e que conta obrigatória reverte o ACCS-03 (já entregue). A autora escolheu conta obrigatória numa fase própria depois da Fase 3.

---

## Claude's Discretion

- Paginação dentro de um capítulo longo
- Onde fica a linha "Fulano entrou na mesa"
- Trocar o título de um capítulo depois de aberto
- Editar em capítulo encerrado (leitura: continua possível; o UI-SPEC confirma)
- Nome e "Minhas mesas" quando o código de recuperação é usado
- Migração da "Sessão 1" em mesas só com eventos de sistema
- Formato dos eventos novos e versão do protocolo

## Deferred Ideas

- Sistema de contas (e-mail e senha, Discord, Google), obrigatório, numa fase nova depois da Fase 3; reverte ACCS-03
- Hierarquia saga > campanha > sessões
- Apagar a própria mensagem de texto
