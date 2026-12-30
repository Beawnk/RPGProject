# Roadmap: RPGProject

## Overview

RPGProject goes from an empty repo to a narrative virtual tabletop that a group of beginner friends uses to play one campaign live and async. The work is cut into 7 vertical slices: each phase is playable end to end (React SPA in the Tauri app and in the browser, Cloudflare Worker + one Durable Object per campaign, rules in the pure `packages/core`) and ends with real people using it on two machines. The order follows the dependency chain identity -> table -> seats -> audience-filtered event log -> server dice -> sheet templates -> sheets and click-to-roll -> template editor, with scene/secrets, journal/clues and async built on the same event log. Distribution is not the last step: friends install the app (with the updater already inside) in Phase 3. v1 is done when one campaign runs live and async with real friends.

## Cross-cutting Rules

These hold in every phase, on top of each phase's own success criteria:

- **Two machines + beginner check:** every phase closes with a test on two computers (installed app and/or web version, against the deployed server, never only dev mode) and a check that a beginner does the phase's main action without help.
- **Foundations land in the first slice that needs them:** per-table append-only sequenced event log, device identity and the platform adapter (tauri | browser) in Phase 1; server-side `visibleTo` filtering + automated "player payload" leak test in Phase 2; server dice with idempotency in Phase 3; template schema + safe declarative evaluator in Phase 4.
- **GM is a seat** (`role: gm`, `kind: human | ai`) from Phase 1; GM actions are server commands a non-UI seat could call (v2 AI GM).
- **Rules in `packages/core`** (pure functions, Vitest); Redux Toolkit slices and server handlers stay thin shells.
- **Constraint requirements stay true after their phase:** PLAT-03 (web version), PLAT-05 (welcoming visual, no hidden controls) and PLAT-06 (pt-BR text) are owned by the phase in the traceability table, and every later phase keeps them true.
- **User-facing text is researched first** (author, 2026-12-27): before choosing an error, notice, button or hint, look up how other apps say the same thing in pt-BR and note the source; see "Textos do app" in PROJECT.md.
- **Friends install only from Phase 3 on**, so the first build they receive already carries the updater; before that, friends test through the web version.

## Phases

**Phase Numbering:**

- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Mesa ao vivo** - Criar mesa, entrar por código e trocar narração e ações ao vivo, do app instalado e do navegador (completed 2026-12-17)
- [x] **Phase 2: Feed completo e segredos por assento** - Sussurros, OOC, edição, capítulos e reconexão sem perder nada, com cada assento recebendo só o que pode ver (completed 2026-12-27)
- [x] **Phase 2.2: Visual padrão Estrelas** (INSERTED) - O app com o visual Estrelas + Vela e enfeites animados, que cada pessoa pode desligar (completed 2026-12-27)
- [ ] **Phase 2.1: Mensagens em blocos e respostas** (INSERTED) - Ação e fala na mesma mensagem, sem ninguém cortar no meio, e responder a uma mensagem na história e na Conversa
- [ ] **Phase 2.3: Celular, carregando e textos** (INSERTED) - A mesa confortável no celular, telas de carregando, vazias e de erro com a cara do app, e textos revistos
- [ ] **Phase 2.4: Responder e copiar um bloco** (INSERTED) - Responder a uma ação ou fala específica de uma mensagem, com o destaque chegando nela, e copiar um bloco só; e a barra de rolagem que não salta quando entram mensagens antigas
- [ ] **Phase 3: Dados e a primeira mesa com amigos** - Dados no servidor (públicos, secretos, testes pedidos pelo mestre) e amigos instalando e atualizando o app
- [ ] **Phase 3.1: Contas de usuário** (INSERTED) - Conta obrigatória com e-mail e senha, Discord ou Google, a mesma conta em vários aparelhos
- [ ] **Phase 4: Fichas de personagem** - Modelos prontos (Ordem Paranormal e genérico), criação guiada, rolar clicando na ficha e glossário
- [ ] **Phase 5: Editor de modelos e tema da campanha** - Editor de formulário para modelos, importar/exportar JSON e tema visual por campanha
- [ ] **Phase 6: Cena, segredos e ferramentas de mesa** - Cena atual, segredos do mestre, tela do mestre, linhas abertas, iniciativa, sessão zero e X-card
- [ ] **Phase 7: Resumos, pistas e jogo async** - Diário da sessão, caderno e quadro de pistas, retorno ao assíncrono e avisos com o app fechado

## Phase Details

### Phase 1: Mesa ao vivo

**Goal**: O mestre cria uma mesa, convida um amigo por código e os dois trocam narração e ações ao vivo, um no app instalado e outro no navegador, pelo servidor publicado.
**Mode:** mvp
**Depends on**: Nothing (first phase)
**Requirements**: ACCS-02, ACCS-03, ACCS-04, ACCS-07, FEED-01, FEED-02, FEED-07, PLAT-03, PLAT-06
**Success Criteria** (what must be TRUE):

  1. O mestre cria uma mesa com um nome e gera um convite (código e link) que expira e pode ser revogado; um convite vencido ou revogado não deixa entrar e explica o motivo em pt-BR.
  2. Um amigo entra na mesa só com o código e um nome de exibição, sem e-mail nem senha, e continua sendo o mesmo participante depois de fechar e reabrir o app.
  3. O mestre publica narração e o jogador publica a ação da personagem; a mensagem aparece na hora para os dois, sem recarregar, e cada um vê quem está online na mesa.
  4. O app instalado (build de produção, não o modo dev) e a versão web no navegador abrem a mesma mesa no servidor publicado, com todo o texto visível em pt-BR.
  5. Teste em dois computadores (app instalado + versão web): um amigo iniciante, pela versão web e sem ajuda, entra pelo código e manda a primeira ação.

**Plans**: 11/11 plans executed

Plans:
**Wave 1**

- [x] 01-01-PLAN.md — Esqueleto local, servidor: aprovação das dependências, monorepo, criar mesa pela API (Worker + Durable Objects SQLite)

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 01-02-PLAN.md — Esqueleto local, tela: SPA React servida pelo Worker cria a mesa, textos pt-BR e trava de lint

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 01-03-PLAN.md — Esqueleto publicado: app Tauri com token no cofre do Windows, CI do instalador, deploy e instalação pela autora

**Wave 4** *(blocked on Wave 3 completion)*

- [x] 01-04-PLAN.md — Entrar na mesa com código: convite de 7 dias, prévia, motivos de recusa em pt-BR, mesa cheia

**Wave 5** *(blocked on Wave 4 completion)*

- [x] 01-05-PLAN.md — O mestre controla o convite: revogar, gerar código novo, copiar código/link/mensagem

**Wave 6** *(blocked on Wave 5 completion)*

- [x] 01-06-PLAN.md — Narração e ações ao vivo: mensagens idempotentes, WebSocket com tickets, compositor

**Wave 7** *(blocked on Wave 6 completion)*

- [x] 01-07-PLAN.md — Feed legível: anatomia dos três tipos, horário, divisória de dia, rolagem, estados vazios

**Wave 8** *(blocked on Wave 7 completion)*

- [x] 01-08-PLAN.md — Minhas mesas, boas-vindas e trocar o nome

**Wave 9** *(blocked on Wave 8 completion)*

- [x] 01-09-PLAN.md — Saída para todo beco: mesa que não abre ou sumiu, lista com erro, aparelho não reconhecido

**Wave 10** *(blocked on Wave 9 completion)*

- [x] 01-10-PLAN.md — Quem está online e estados de conexão (presença, reconexão, telas estreitas)

**Wave 11** *(blocked on Wave 10 completion)*

- [x] 01-11-PLAN.md — Publicar e testar em dois computadores com um amigo iniciante

**UI hint**: yes
**Foundations**: monorepo (`apps/desktop`, `apps/server`, `packages/core`), per-table sequenced event log with idempotent commands, device token in the OS vault, platform adapter (tauri | browser), centralized pt-BR strings, deployed Worker + Durable Object, CI building the installer.
**Research flag**: yes — Durable Objects WebSocket Hibernation in JS, Hono v5, wrangler + `@cloudflare/vitest-pool-workers` (Vitest 4.1), Tauri production origin/CSP (`http://tauri.localhost`), keyring token storage, Pinia 3 vs 4.

### Phase 2: Feed completo e segredos por assento

**Goal**: O feed vira a conversa completa da mesa: cada assento recebe só o que pode ver, sussurros e OOC funcionam, a sessão se divide em capítulos e nada se perde quando a conexão cai.
**Mode:** mvp
**Depends on**: Phase 1
**Requirements**: ACCS-05, ACCS-06, FEED-03, FEED-04, FEED-05, FEED-06, FEED-08
**Success Criteria** (what must be TRUE):

  1. O mestre sussurra para um jogador e só os dois veem a mensagem; um terceiro participante não a recebe ao vivo nem ao carregar o histórico, e um teste automático confere o que o servidor envia a cada assento.
  2. Qualquer participante escreve fora da personagem (OOC), que aparece com visual mais discreto; o autor edita a própria mensagem de texto e todos veem a marca "editada".
  3. O mestre abre e encerra um capítulo da sessão que dura mais de um dia, e o feed mostra onde cada capítulo começa e termina.
  4. Depois de derrubar a rede, suspender o notebook ou reiniciar o servidor no meio da conversa, o app recupera tudo o que perdeu, sem mensagem duplicada nem pulada.
  5. Teste em dois computadores: um participante iniciante recupera, sem ajuda, o próprio assento no segundo computador com o convite de recuperação gerado pelo mestre.

**Plans**: 16/16 plans executed

Plans:
**Wave 1**

- [x] 02-01-PLAN.md — Sessões de ponta a ponta no feed atual: regras no core, lista de sessões com revisão, migração v4 (congelada depois deste plano), abrir a Sessão 1, D4 e a história travada sem sessão aberta

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 02-02-PLAN.md — Um chat por sessão e `visibleTo` em toda saída: protocolo v2, os dois pontos de saída, janelas por sessão e respostas atrasadas que não mudam a tela

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 02-03-PLAN.md — Conversa (OOC): tipo `ooc`, coluna com abas, lista e compositor próprios, rascunho guardado, IN-01

**Wave 4** *(blocked on Wave 3 completion)*

- [x] 02-04-PLAN.md — Sussurros nos dois compositores ("Para:"), com o teste de vazamento nascendo junto

**Wave 5** *(blocked on Wave 4 completion)*

- [x] 02-05-PLAN.md — Recuperação ao reconectar por `headSeq`, regra para recuperação que falha, recarga em ausência longa (D-33) e IN-03

**Wave 6** *(blocked on Wave 5 completion)*

- [x] 02-06-PLAN.md — Encerrar e reabrir sessão: menu ⋯, confirmação, avisos, linhas no feed e "Pedir a próxima sessão"

**Wave 7** *(blocked on Wave 6 completion)*

- [x] 02-07-PLAN.md — Navegar entre sessões: trilho e lista, ler uma sessão antiga, D4 com sessão aberta e D5 (título)

**Wave 8** *(blocked on Wave 7 completion)*

- [x] 02-08-PLAN.md — Paginação por cursor no feed da sessão e na Conversa, com âncora de leitura

**Wave 9** *(blocked on Wave 8 completion)*

- [x] 02-09-PLAN.md — Abas "História | Sussurros" do mestre

**Wave 10** *(blocked on Wave 9 completion)*

- [x] 02-10-PLAN.md — Edição no lugar com a marca "editada"

**Wave 11** *(blocked on Wave 10 completion)*

- [x] 02-11-PLAN.md — Versões anteriores (D6), edição ao vivo e teste completo de recuperação da fase

**Wave 12** *(blocked on Wave 11 completion)*

- [x] 02-12-PLAN.md — Cursor de leitura no servidor e contador de não lidas da Conversa

**Wave 13** *(blocked on Wave 12 completion)*

- [x] 02-13-PLAN.md — Recuperar o lugar: servidor completo (código, mudança de aparelho, assento duplicado, tickets e sockets) e o caminho principal de D3 e S2

**Wave 14** *(blocked on Wave 13 completion)*

- [x] 02-14-PLAN.md — Todos os estados de D3 e S2

**Wave 15** *(blocked on Wave 14 completion)*

- [x] 02-15-PLAN.md — O que o aparelho antigo mostra quando o lugar mudou e o aviso do mestre no README (D-32)

**Wave 16** *(blocked on Wave 15 completion)*

- [x] 02-16-PLAN.md — Smoke completo, aprovação da autora para publicar e teste em dois computadores com um iniciante

**UI hint**: yes
**Foundations**: single `visibleTo(record, seat)` chokepoint on every outbound path (fan-out, catch-up, reads), automated player-payload leak test in CI, catch-up by `headSeq` (never by seq gaps), server-side read cursor per seat.

### Phase 02.2: Visual padrão Estrelas (INSERTED)

**Goal**: O app inteiro ganha o visual escolhido pela autora, Estrelas + Vela, com os enfeites animados ligados por padrão, e cada pessoa pode desligá-los e ficar só com o tema.
**Mode:** mvp
**Depends on**: Phase 2
**Requirements**: PLAT-09
**Success Criteria** (what must be TRUE):

  1. Quem abre o app pela primeira vez vê todas as telas (início, entrada na mesa, mesa, diálogos e menus) no visual Estrelas + Vela, sem nenhum controle fora do lugar de hoje.
  2. Os enfeites vêm ligados: lua, estrelas que piscam, serra com a casa no fundo do feed e lampião na barra lateral, como no formato "Estrelas" do sketch 001.
  3. A pessoa desliga os enfeites no app e fica só com o tema normal; a escolha vale só para ela e continua depois de fechar e reabrir, no app instalado e no navegador.
  4. Com "reduzir movimento" ligado no sistema, nada se mexe, mesmo com os enfeites ligados.
  5. Todo texto tem contraste mínimo de 4,5:1, inclusive por cima da serra com o feed cheio, e rolar o feed continua fluido num computador fraco com os enfeites ligados.
  6. Teste em dois computadores: um amigo encontra a opção e desliga os enfeites sem ajuda.

**Plans:** 12/12 plans complete

Plans:

**Wave 1**

- [x] 02.2-01-PLAN.md — Retrato das medidas de hoje e o primeiro caminho inteiro: céu e lua em Boas-vindas, que o ⋯ desliga

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 02.2-02-PLAN.md — As variáveis de Vela e Estrelas, provadas por teste de contraste, e os controles nas cores novas

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 02.2-03-PLAN.md — Diálogos, menus e telas de fora no formato Estrelas
- [x] 02.2-04-PLAN.md — A mesa por fora: painéis, trilho e abas
- [x] 02.2-05-PLAN.md — A mesa por dentro: mensagens, cores das pessoas e ordem de chegada

**Wave 4** *(blocked on Wave 3 completion)*

- [x] 02.2-06-PLAN.md — O ⋯ com "Enfeites" em todas as telas, para todos
- [x] 02.2-07-PLAN.md — O céu completo nas telas de fora

**Wave 5** *(blocked on Wave 4 completion)*

- [x] 02.2-08-PLAN.md — A mesa com lua, serra e lampião, no computador e na tela estreita

**Wave 6** *(blocked on Wave 5 completion)*

- [x] 02.2-09-PLAN.md — Pausa com a janela escondida ou minimizada e a medida de desempenho
- [x] 02.2-10-PLAN.md — O contrato e a prévia da Fase 2.1 no visual novo

**Wave 7** *(blocked on Wave 6 completion)*

- [x] 02.2-11-PLAN.md — A Quicksand no repositório, com o ok da autora antes de baixar

**Wave 8** *(blocked on Wave 7 completion)*

- [x] 02.2-12-PLAN.md — Conferência geral, publicação com aprovação e teste em dois computadores

**UI hint**: yes
**Referência**: `.planning/sketches/001-paleta-e-formato/index.html` (abre em Estrelas + Vela; "Estrelas sem enfeites" é o tema com a opção desligada). Decisões em `SEED-004`.
**Decidido na discussão** (2026-12-25, `02.2-CONTEXT.md` e sketch 002): a opção fica no menu ⋯, em todas as telas e para todos; as telas de fora da mesa ganham o céu completo; a mesa no celular ganha lampião, estrelas e uma lua apagada no fundo do feed, sem serra; a Quicksand entra como arquivo no repositório.
**Foundations**: cores, fonte e forma saem de variáveis CSS, para a Phase 5 trocar o tema por campanha sem mexer nos componentes; os enfeites ficam num componente à parte, que some inteiro quando desligado.
**Ordem**: vem antes da Phase 2.1, por decisão da autora (2026-12-25), para as telas de blocos e respostas já nascerem no visual novo. Ao fechar esta fase, atualizar a seção Color da `02.1-UI-SPEC.md` e a prévia, que ainda mostram o visual antigo.

### Phase 02.1: Mensagens em blocos e respostas (INSERTED)

**Goal**: O jogador junta ações e falas numa mensagem só, que ninguém corta no meio, e qualquer participante responde a uma mensagem específica, na história e na Conversa.
**Mode:** mvp
**Depends on**: Phase 2.2 (o visual padrão vem antes, decisão da autora em 2026-12-25)
**Requirements**: FEED-10, FEED-11
**Success Criteria** (what must be TRUE):

  1. Um jogador monta uma mensagem com vários blocos de ação e de fala, na ordem que quiser, e todos a recebem inteira, como uma mensagem só, mesmo com outra pessoa escrevendo ao mesmo tempo; o limite de 8.000 caracteres vale para a soma dos blocos.
  2. O autor edita o texto de cada bloco, a ordem e os tipos não mudam, e as versões anteriores mostram a mensagem inteira; as mensagens antigas continuam legíveis e editáveis.
  3. Qualquer participante responde a uma mensagem, na história ou na Conversa; a resposta mostra um trecho da original, que leva até ela.
  4. A resposta a um sussurro vai só para quem está nele, o servidor recusa ampliar o público, e o teste automático de vazamento confere que ninguém de fora recebe a resposta nem o trecho.
  5. Teste em dois computadores: um iniciante manda uma ação com uma fala na mesma mensagem e responde a uma mensagem, sem ajuda.

**Plans**: 12/12 plans executed
**Wave 1**

- [x] 02.1-01-PLAN.md — O formato de blocos do banco à tela, com a migração v5; as mesas antigas são convertidas e o app continua igual

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 02.1-02-PLAN.md — Protocolo v3, conexões de página antiga encerradas, fumaça e medidas no formato novo

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 02.1-03-PLAN.md — O "+" com ação e fala na mesma mensagem: trocar o tipo, mover, remover, desfazer, e o feed com vários blocos

**Wave 4** *(blocked on Wave 3 completion)*

- [x] 02.1-04-PLAN.md — Três pontinhos no "Enviar", textos novos de erro e botões de 36px com área de toque de 44px

**Wave 5** *(blocked on Wave 4 completion)*

- [x] 02.1-05-PLAN.md — Edição bloco a bloco e versões com a mensagem inteira

**Wave 6** *(blocked on Wave 5 completion)*

- [x] 02.1-06-PLAN.md — Responder a uma mensagem pública, na história e na Conversa, com o trecho da original

**Wave 7** *(blocked on Wave 6 completion)*

- [x] 02.1-07-PLAN.md — Responder a um sussurro: público conferido pelo servidor, "Para:" travado e teste de vazamento

**Wave 8** *(blocked on Wave 7 completion)*

- [x] 02.1-08-PLAN.md — "Ir para o fim", direto na última página, e rolagem leve em história longa

**Wave 9** *(blocked on Wave 8 completion)*

- [x] 02.1-09-PLAN.md — Pulo até a original, busca página por página e "Voltar para a resposta"

**Wave 10** *(blocked on Wave 9 completion)*

- [x] 02.1-10-PLAN.md — Menu ao segurar no toque e uma mensagem por vez no teclado

**Wave 11** *(blocked on Wave 10 completion)*

- [x] 02.1-11-PLAN.md — Fumaça completa, medidas no celular, prints do README e roteiro do teste

**Wave 12** *(blocked on Wave 11 completion)*

- [x] 02.1-12-PLAN.md — Aprovação da autora para publicar, deploy e teste em dois computadores e num celular

**UI hint**: yes
**UI reminders** (autora, 2026-12-24, depois de testar no modo celular do navegador, com toque simulado; entram na UI-SPEC desta fase):

  - Revisar o app em tela de celular: os botões estão um pouco grandes e devem ficar um pouco menores. Hoje quase todos têm 44px no toque; a UI-SPEC propõe o novo tamanho e pode manter a área de toque maior que o desenho do botão.
  - Menu de opções da mensagem no toque, **quando houver mais do que as duas opções de hoje** (Copiar texto e Editar): ver "Opções de mensagem" em 02-UI-SPEC.md. Se esta fase não criar opção nova, passar este item para a fase seguinte com tela.

  Responder (FEED-11) é a terceira opção, então o menu entra nesta fase.

  - Botão "Ir para o fim" na história e na Conversa (autora, 2026-12-27, pedido do amigo no teste): ver "Botão flutuante da lista" em 02.1-UI-SPEC.md.
  - **Saiu desta fase** (autora, 2026-12-27): sessões no celular e o resto do que foi decidido no mesmo dia vão para a Phase 2.3. Aqui ficam blocos, respostas, o menu ao segurar, "Ir para o fim", o erro ao enviar, os botões do compositor em 36px e os três pontinhos do "Enviar".

**Ao fechar esta fase** (pedido da autora, 2026-12-27): refazer os prints do README com `node scripts/ui-measure.mjs prints` e conferir cada um. Antes, pôr na cena do script (`SCENE`) uma mensagem com ação e fala juntas e uma resposta, para os prints mostrarem o que a fase trouxe. A nota do portfólio usa as mesmas imagens, pelo GitHub.

**Foundations**: a mensagem é uma lista ordenada de blocos num evento só, pronta para a rolagem entrar como mais um tipo de bloco na Phase 3; a resposta guarda só a referência da original, nunca uma cópia do texto.

### Phase 02.3: Celular, carregando e textos (INSERTED)

**Goal**: A mesa fica confortável no celular, com a história na largura toda, e o app inteiro espera, falha e fala com a pessoa do mesmo jeito: desenhos no estilo Estrelas e textos claros, com dicas que cada um pode desligar.
**Mode:** mvp
**Depends on**: Phase 2.1 (usa os três pontinhos e o compositor novos)
**Requirements**: PLAT-10
**Success Criteria** (what must be TRUE):

  1. Numa tela de 360px, a barra lateral não aparece, a história usa a largura toda, e tocar no título da mesa abre a lista de sessões por cima do chat; de 640px em diante, a barra continua como hoje.
  2. A pessoa sabe se a sessão que está lendo está aberta (livro aberto) ou encerrada (livro fechado), no celular e no computador, sem depender só da cor; numa mesa sem sessão, o trilho mostra a pena no tinteiro.
  3. As telas de carregando, vazias e de erro desta fase mostram o desenho aprovado e um caminho para seguir; com "Enfeites" desligado, o desenho de carregando dá lugar aos três pontinhos com texto; com "reduzir movimento", nada se mexe.
  4. Nenhum texto do app diz "Tentar de novo", "tente de novo", "Não deu" ou "Revogar convite", e os textos novos têm a fonte da pesquisa anotada.
  5. Teste em dois aparelhos, um deles um celular de verdade: um iniciante troca de sessão sem ajuda, e a autora diz se o nome da mesa deslizando cansa.
  6. Cada pessoa desliga e liga as "Dicas" no menu ⋯, só para ela: somem as frases em volta das caixas de escrever, e continuam à vista quem lê o sussurro, a falta de conexão, o contador e os erros.
  7. A cor dos erros não se confunde com a da "ação" nem com o laranja dos botões, com contraste de 4,5:1 ou mais.
  8. O trilho, a peninha, a portinha, o ícone de enviar e o acampamento foram comparados lado a lado com os de hoje, e o app mostra os que a autora escolheu.

**Plans**: TBD
**UI hint**: yes
**Antes de planejar**: rodar o `/gsd-ui-phase 2.3`, em três sessões (A: dicas, erros e blocos cinza, **feita em 2026-12-28**; B: trilho e luz ao passar o mouse, **feita em 2026-12-29**; C: ícones, acampamento e varredura). A discussão foi feita em 2026-12-27 e 28; por decisão da autora, nada sai da fase, mesmo que ela fique grande.
**Nome do app**: em aberto, com quatro finalistas (D-46 do `02.3-CONTEXT.md`). Decidir antes do primeiro instalador da Phase 3.
**Contrato de UI**: `02.1-UI-SPEC.md` para D-13 a D-30 (a divisão das seções está em `02.3-UI-SPEC.md`) e a própria `02.3-UI-SPEC.md` de D-31 em diante. Decisões em `02.3-CONTEXT.md`.

**Ordem**: depois da Phase 2.1 e antes da Phase 3, por decisão da autora (2026-12-27): a 2.1 tinha crescido além de blocos e respostas.

**Ao fechar esta fase**: refazer de novo `celular.png`, `convite.png` e os outros prints que mudarem, com `node scripts/ui-measure.mjs prints`.

### Phase 02.4: Responder e copiar um bloco (INSERTED)

**Goal**: Quem lê uma mensagem de vários blocos responde ou copia só o bloco que interessa, e a resposta leva até ele.
**Mode:** mvp
**Depends on**: Phase 2.1 (blocos, respostas e o destaque da mensagem alcançada) e Phase 2.3
**Requirements**: FEED-12
**Success Criteria** (what must be TRUE):

  1. Numa mensagem com ação e fala, a pessoa escolhe um dos blocos e responde só a ele, no computador e no celular; a citação mostra o trecho daquele bloco.
  2. Clicar nessa citação leva até a mensagem e destaca o bloco respondido, e não a mensagem inteira; responder à mensagem inteira continua possível.
  3. A pessoa copia o texto de um bloco só, no computador e no celular.
  4. A resposta a um bloco de um sussurro continua só entre quem está nele, provado pelo teste de vazamento, e as respostas antigas continuam funcionando.
  5. Arrastar a barra de rolagem até o começo de uma sessão comprida, logo depois de abrir a mesa, não faz a lista saltar quando entram mensagens antigas, na história e na Conversa.

**Plans**: TBD
**UI hint**: yes
**Origem**: pedido de um amigo no teste de 2026-12-30, com a concordância da autora (`02.1-UAT.md`, "Asks that are new scope"; `todos/pending/2026-12-30-responder-e-copiar-um-bloco.md`).
**Ordem**: depois da Phase 2.3 e antes da Phase 3, por decisão da autora (2026-12-30), para a rolagem, que também será um bloco, já nascer podendo ser respondida.
**Atenção**: mexe no formato da resposta (`reply_to_seq` guarda só a mensagem) e pede uma migração nova no servidor; a v5 está congelada. O salto da barra (autora, 2026-12-30) tem estudo em `todos/pending/2026-12-30-barra-que-salta-com-paginas-antigas.md`.

### Phase 3: Dados e a primeira mesa com amigos

**Goal**: Os amigos instalam o app no próprio Windows e jogam uma cena com dados rolados pelo servidor, que ninguém forja nem repete, incluindo rolagens secretas do mestre e testes pedidos por ele.
**Mode:** mvp
**Depends on**: Phase 2.1 (a rolagem é um bloco da mensagem) e Phase 2.4 (responder a um bloco)
**Requirements**: DICE-01, DICE-02, DICE-03, DICE-04, DICE-05, DICE-06, DICE-09, DICE-10, DICE-11, DICE-12, ACCS-11, PLAT-01, PLAT-02, PLAT-04
**Scope note** (autora, 2026-12-24): DICE-09 (anular rolagem), DICE-10 (dificuldade na rolagem do mestre), DICE-11 (teste resistido), DICE-12 (rolagem dentro da mensagem) e ACCS-11 (levar o lugar do navegador para o app) entraram na discussão da fase. DICE-11 é o último plano e pode passar para a fase seguinte sem travar esta: nenhum critério de sucesso nem outro plano depende dele.
**Success Criteria** (what must be TRUE):

  1. Um participante rola uma expressão em notação (ex.: `2d20kh1+3`) e todos veem um cartão em linguagem simples com cada dado e o total, enquanto os dados animam mostrando o resultado que o servidor já decidiu; clique duplo ou reenvio depois de a rede cair nunca gera uma segunda rolagem.
  2. O mestre rola em segredo (nenhum jogador recebe o resultado) e depois revela, e todos veem o mesmo número que foi rolado antes.
  3. O mestre pede um teste a um jogador com a dificuldade definida antes; o jogador resolve com um clique, sem saber notação, e o cartão diz "sucesso" ou "falha".
  4. Um amigo instala o app no Windows dele seguindo o guia em pt-BR (SmartScreen, Smart App Control, antivírus), o link de convite abre o app direto na mesa (com o código digitado como alternativa) e o app se atualiza sozinho da versão instalada para a seguinte; quem não conseguir instalar joga pela versão web.
  5. Teste em dois computadores de amigos: um iniciante recebe o pedido de teste do mestre e o resolve sem ajuda.

**Plans**: TBD
**UI hint**: yes
**UI reminder**: Anular rolagem (DICE-09) é uma opção de mensagem nova e entra no menu de opções criado na Phase 2.1.
**Foundations**: dice engine in `core/dice` (ported from `Work/Utils/scripts/rolar.py`, seeded RNG in tests), CSPRNG with rejection sampling on the server, intent-only roll API with unique idempotency key, reveal as a new event, NSIS per-user installer + updater with the private key backed up outside the repo and the vaults, fixed bundle identifier and deep-link scheme.
**Research flag**: yes — `tauri-action` setup, updater on a public vs private repo, deep link + single instance on Windows, Smart App Control / Kaspersky behavior (VirusTotal and false-positive routine).

### Phase 03.1: Contas de usuário (INSERTED)

**Goal**: Cada pessoa tem uma conta (e-mail e senha, ou Discord, ou Google) e entra com ela em qualquer aparelho, com todas as mesas, em vez de a identidade ficar presa ao aparelho.
**Mode:** mvp
**Depends on**: Phase 3 (o login com Discord e Google volta ao app pelo deep link da Fase 3)
**Requirements**: ACCS-08, ACCS-09, ACCS-10 (substitui o ACCS-03 da Fase 1)
**Success Criteria** (what must be TRUE):

  1. Na primeira abertura a pessoa cria uma conta com e-mail e senha antes da primeira mesa; consegue sair, entrar de novo e trocar a senha esquecida por e-mail.
  2. A pessoa entra com Discord ou com Google, pelo navegador do sistema, e volta ao app já dentro da conta; as duas formas levam à mesma conta quando ela as liga.
  3. A mesma conta fica aberta em dois aparelhos ao mesmo tempo (app instalado e versão web), com todas as mesas, o mesmo nome e o mesmo assento em cada mesa.
  4. Nenhuma identidade de aparelho das fases anteriores precisa ser migrada: todos os dados até a v1 são de teste e podem ser zerados (decisão da autora, 2026-12-17).
  5. Teste em dois computadores: um amigo iniciante cria a conta e entra na mesa pelo convite sem ajuda.

**Plans**: TBD
**UI hint**: yes
**Research flag**: yes — hash de senha no Worker (limite de CPU do plano grátis, rodar no Durable Object), serviço de envio de e-mail para "esqueci a senha" (dependência nova, aprovação da autora), OAuth do Google e do Discord num app Tauri (navegador do sistema + deep link ou loopback; o Google recusa webview embutida), o que vira o código de recuperação do mestre (ACCS-05) com contas, e privacidade de guardar e-mail dos amigos.

### Phase 4: Fichas de personagem

**Goal**: Cada jogador tem a ficha do sistema da mesa, criada num passo a passo guiado, rola clicando nela sem saber notação e entende os termos do sistema na hora.
**Mode:** mvp
**Depends on**: Phase 3
**Requirements**: ACCS-01, SHEET-01, SHEET-02, SHEET-03, SHEET-04, SHEET-05, SHEET-06, SHEET-07, SHEET-08, TOOL-01
**Success Criteria** (what must be TRUE):

  1. O mestre cria uma mesa escolhendo o modelo de ficha entre os dois que vêm prontos, Ordem Paranormal e genérico, cada um com seções, campos, barras, valores derivados, ações de rolagem, glossário e escala de dificuldade.
  2. Um jogador iniciante cria a personagem sem ajuda, num passo a passo gerado a partir do modelo da mesa.
  3. O jogador clica num atributo, perícia ou ataque e o servidor monta a rolagem a partir da ficha guardada (o app não manda número nenhum), inclusive o caso de atributo zero de Ordem Paranormal.
  4. Jogador e mestre ajustam vida, sanidade e outras barras com botões de mais e menos, e o painel do grupo mostra as barras de todas as personagens, atualizado para todos.
  5. Teste em dois computadores: passar o mouse ou tocar em "DT", "Sanidade" e outros termos do sistema mostra a explicação do glossário.

**Plans**: TBD
**UI hint**: yes
**Foundations**: data-only template schema (Zod) with fixed block types, tiny declarative evaluator (field refs, arithmetic, min/max/floor, dice with field-driven count, kh/kl, one conditional), never `eval`/`new Function`; characters keyed by field id with `template_version`.
**Research flag**: yes — template schema + safe evaluator design, proven by writing Ordem Paranormal and the generic template as JSON before any sheet UI (two-system spike).

### Phase 5: Editor de modelos e tema da campanha

**Goal**: O mestre adapta a mesa ao próprio sistema e ao clima da campanha: monta modelos de ficha num editor de formulário, troca modelos por arquivo e escolhe o tema visual.
**Mode:** mvp
**Depends on**: Phase 4
**Requirements**: SHEET-09, SHEET-10, SHEET-11, PLAT-05
**Success Criteria** (what must be TRUE):

  1. O mestre recria o modelo genérico no editor de formulário (seções, campos, barras, ações de rolagem, glossário e escala de dificuldade), sem IA e sem escrever código, e um jogador cria uma ficha a partir dele.
  2. O mestre altera um modelo em uso (adiciona, renomeia ou remove um campo, com confirmação) e as fichas que já existem mantêm seus dados; o valor de um campo removido fica guardado, não apagado.
  3. O mestre exporta um modelo em arquivo JSON e o importa em outra mesa; um arquivo inválido é recusado com uma explicação em pt-BR.
  4. O mestre escolhe o tema da campanha e todos veem a mesa com esse visual com cara de jogo, sem nenhum controle necessário escondido ou ilegível (contraste conferido).
  5. Teste em dois computadores: um amigo iniciante adiciona uma perícia a um modelo sem ajuda e a vê aparecer na ficha.

**Temas já escolhidos pela autora** (2026-12-25): formatos Estrelas, Cápsula, Aurora, Blocos e Pixel; paletas Vela, Hora azul, Café e pêssego, Rosa antigo, Anoitecer, Cerejeira, Amanhecer e Eclipse. O padrão é Estrelas + Vela (Phase 2.2). Detalhes e as ideias guardadas em `.planning/seeds/SEED-004-temas-visuais-da-campanha.md`.
**Acessibilidade das fontes** (autora, 2026-12-25): tirar a fonte pixelada do formato Pixel e usar uma fonte amigável para dislexia em qualquer formato. Entra com os temas ou num update logo depois; ver `.planning/seeds/SEED-005-acessibilidade-das-fontes.md`.

**Plans**: TBD
**UI hint**: yes

### Phase 6: Cena, segredos e ferramentas de mesa

**Goal**: O mestre conduz a mesa com a cena atual, segredos que só ele vê e uma tela do mestre, e o grupo ganha as ferramentas de mesa: iniciativa, sessão zero e X-card.
**Mode:** mvp
**Depends on**: Phase 3
**Requirements**: GM-01, GM-02, GM-03, GM-04, GM-05, GM-06, TOOL-02, TOOL-03, TOOL-04
**Success Criteria** (what must be TRUE):

  1. O mestre define a cena atual (onde, quando, quem está, o que está em jogo), que todos veem, e anota a parte secreta da cena (perigos, dificuldades), que nenhum jogador recebe.
  2. O mestre registra NPCs, lugares e itens com lado público e lado secreto e revela um segredo para um jogador ou para todos; antes da revelação, o teste automático confirma que o segredo não sai do servidor para nenhum jogador.
  3. A tela do mestre reúne a cena secreta, os segredos e os pedidos de teste pendentes, e a lista de linhas abertas (missões, mistérios, promessas) é editada pelo mestre e vista pelos jogadores.
  4. O mestre monta uma lista de iniciativa simples para o combate, a sessão zero registra as linhas e os véus da mesa para todos verem, e um jogador aciona o X-card e o mestre recebe o aviso sem saber quem foi (o servidor não envia o autor).
  5. Teste em dois computadores: um jogador iniciante encontra a cena atual e as linhas abertas sem ajuda.

**Plans**: TBD
**UI hint**: yes
**Foundations**: secrets only in `gm_*` storage, `buildGmContext` (GM screen today, v2 AI GM context later).

### Phase 7: Resumos, pistas e jogo async

**Goal**: A campanha continua entre as sessões: resumos e pistas guardam a história, quem volta sabe o que perdeu e de quem é a vez, e o grupo é avisado de novidades mesmo com o app fechado.
**Mode:** mvp
**Depends on**: Phase 6
**Requirements**: JOUR-01, JOUR-02, JOUR-03, JOUR-04, JOUR-05, JOUR-06, ASYNC-01, ASYNC-02, ASYNC-03, ASYNC-04
**Success Criteria** (what must be TRUE):

  1. O mestre escreve o resumo oficial da sessão como rascunho e publica para todos, e cada jogador escreve o próprio resumo complementar.
  2. O jogador anota pistas no caderno privado, que o mestre só vê quando o jogador compartilha uma anotação; o jogador promove uma pista para o quadro do grupo como cópia, e o mestre entrega uma pista ou documento direto no quadro.
  3. Ao abrir a mesa, o participante vê a divisória do que não leu, um resumo "enquanto você estava fora" e o aviso "esperando por..." dizendo de quem é a vez ou quem precisa responder.
  4. Com o app fechado, o canal do Discord da mesa recebe um resumo agrupado das novidades, sem nenhum conteúdo do mestre; com o app minimizado na bandeja, o Windows mostra uma notificação de novidade.
  5. Critério de pronto do v1: uma campanha nova roda com os amigos de verdade, ao vivo e no assíncrono, em computadores diferentes, e os iniciantes jogam sem ajuda.

**Plans**: TBD
**UI hint**: yes
**Research flag**: yes — Discord webhook digest (debounce via Durable Object alarm, rate limits), WebView2 hidden in the tray holding a WebSocket (spike before relying on tray toasts), Windows toast identity from the installed build.

## Progress

**Execution Order:**
Phases execute in this order (2.2 comes before 2.1 by the author's decision, 2026-12-25): 1 → 2 → 2.2 → 2.1 → 2.3 → 2.4 → 3 → 3.1 → 4 → 5 → 6 → 7

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Mesa ao vivo | 11/11 | Complete    | 2026-12-17 |
| 2. Feed completo e segredos por assento | 16/16 | Complete    | 2026-12-27 |
| 2.2. Visual padrão Estrelas | 12/12 | Complete    | 2026-12-27 |
| 2.1. Mensagens em blocos e respostas | 12/12 | In Progress|  |
| 2.3. Celular, carregando e textos | 0/TBD | Not started | - |
| 2.4. Responder e copiar um bloco | 0/TBD | Not started | - |
| 3. Dados e a primeira mesa com amigos | 0/TBD | Not started | - |
| 3.1. Contas de usuário | 0/TBD | Not started | - |
| 4. Fichas de personagem | 0/TBD | Not started | - |
| 5. Editor de modelos e tema da campanha | 0/TBD | Not started | - |
| 6. Cena, segredos e ferramentas de mesa | 0/TBD | Not started | - |
| 7. Resumos, pistas e jogo async | 0/TBD | Not started | - |
