# Requirements: RPGProject

**Defined:** 2026-12-15
**Core Value:** Um grupo de amigos, a maioria iniciante em RPG, consegue jogar uma campanha inteira no app (ao vivo e no assíncrono) com narração, dados que ninguém forja e fichas do sistema, sem precisar entender notação de dados nem regras de cor.

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Mesa e acesso

- [ ] **ACCS-01**: Mestre cria uma mesa (campanha) com nome e o modelo de ficha do sistema
- [x] **ACCS-02**: Mestre convida amigos por link ou código; o convite expira e pode ser revogado
- [x] **ACCS-03**: Amigo entra na mesa só com um nome de exibição, sem cadastro de e-mail e senha *(substituído pelo ACCS-08 na Phase 3.1, decisão da autora em 2026-12-17: conta obrigatória; vale até a Phase 3.1 entrar)*
- [x] **ACCS-04**: Participante continua com a mesma identidade depois de fechar e reabrir o app (token do aparelho guardado no cofre do sistema)
- [x] **ACCS-05**: Participante recupera o próprio assento em outro aparelho com um convite de recuperação gerado pelo mestre
- [x] **ACCS-06**: Cada participante ocupa um assento com papel (mestre ou jogador), e o servidor só envia a cada assento o que ele pode ver
- [x] **ACCS-07**: Participantes veem quem está online na mesa
- [ ] **ACCS-08**: Para entrar no app a pessoa cria uma conta com e-mail e senha (cadastro, entrar, sair, esqueci a senha)
- [ ] **ACCS-09**: A pessoa também pode entrar com Discord ou com Google, ligados à mesma conta
- [ ] **ACCS-10**: A mesma conta funciona em vários aparelhos ao mesmo tempo, com todas as mesas e o mesmo nome
- [ ] **ACCS-11**: Quem já tem lugar numa mesa pelo navegador leva esse lugar para o app instalado com "Abrir no app", sem código do mestre; vale também para o mestre *(acrescentado pela autora na discussão da Fase 3, 2026-12-24; as contas da Phase 3.1 substituem)*

### Feed da sessão

- [x] **FEED-01**: Mestre publica narração no feed da sessão
- [x] **FEED-02**: Jogador publica ação ou fala da personagem
- [x] **FEED-03**: Qualquer participante escreve fora da personagem (OOC), com visual mais discreto e fora do diário
- [x] **FEED-04**: Qualquer participante sussurra para um ou mais participantes; só eles e o mestre veem a mensagem (ampliado pela autora na discussão da Fase 2, 2026-12-17; antes: só mestre para um jogador)
- [x] **FEED-05**: Autor edita a própria mensagem de texto, que fica marcada como editada; rolagens não podem ser editadas nem apagadas
- [x] **FEED-06**: Mestre abre e encerra sessões (capítulos), que podem durar vários dias
- [x] **FEED-07**: Mensagens novas aparecem para todos os conectados sem recarregar
- [x] **FEED-08**: Ao reconectar, o app recupera tudo o que perdeu, sem duplicar nem pular eventos
- [ ] **FEED-10**: Jogador junta vários blocos de ação e de fala, em qualquer ordem, numa mensagem só, com o limite de caracteres valendo para a soma
- [ ] **FEED-11**: Participante responde a uma mensagem específica, na história e na Conversa; a resposta mostra um trecho da original e leva até ela, e a resposta a um sussurro fica entre quem está nele
- [ ] **FEED-12**: Participante responde a um bloco específico de uma mensagem, e a resposta leva até ele; também copia um bloco só

### Dados

- [ ] **DICE-01**: Participante rola qualquer expressão em notação (NdM, +/-, manter maior/menor), resolvida no servidor
- [ ] **DICE-02**: O resultado aparece para todos com cada dado e o total, num cartão em linguagem simples
- [ ] **DICE-03**: Reenviar o mesmo pedido de rolagem (rede caiu, clique duplo) nunca rola de novo
- [ ] **DICE-04**: Mestre rola em segredo (só ele vê o resultado) e revela depois para todos
- [ ] **DICE-05**: Mestre pede um teste a um jogador com dificuldade guardada antes; o jogador resolve com um clique e o cartão diz sucesso ou falha
- [ ] **DICE-06**: Os dados animam na tela reproduzindo o resultado que o servidor já decidiu
- [ ] **DICE-09**: Mestre anula uma rolagem (de jogador ou dele), sem desfazer; o cartão continua no feed, marcado como anulado e com o número legível
- [ ] **DICE-10**: Mestre põe uma dificuldade opcional nas próprias rolagens, visível ou escondida para os jogadores, e o cartão diz sucesso ou falha
- [ ] **DICE-11**: Mestre pede um teste resistido entre um jogador e um NPC ou entre dois jogadores, e o cartão diz quem ganhou ou que houve empate *(último plano da Phase 3; pode passar para a fase seguinte sem travar a fase)*
- [ ] **DICE-12**: Participante põe uma rolagem dentro da mensagem, junto com os blocos de texto, e tudo chega junto

### Modelos de ficha e fichas

- [ ] **SHEET-01**: Modelo de ficha define seções, campos (número, texto, lista, barra, grupo repetido), valores derivados e ações de rolagem
- [ ] **SHEET-02**: Modelo de ficha inclui o glossário de termos e a escala de dificuldade do sistema
- [ ] **SHEET-03**: O app vem com um modelo pronto de Ordem Paranormal
- [ ] **SHEET-04**: O app vem com um modelo genérico, para sistemas leves
- [ ] **SHEET-05**: Jogador cria a personagem num passo a passo guiado, gerado a partir do modelo
- [ ] **SHEET-06**: Jogador e mestre ajustam as barras da ficha (vida, sanidade etc.) com botões de mais e menos
- [ ] **SHEET-07**: Jogador rola clicando num atributo, perícia ou ataque da ficha, e o servidor monta a rolagem a partir da ficha guardada
- [ ] **SHEET-08**: Passar o mouse (ou tocar) num termo do sistema mostra a explicação do glossário
- [ ] **SHEET-09**: Mestre cria e edita um modelo de ficha num editor de formulário dentro do app, sem IA
- [ ] **SHEET-10**: Alterar um modelo não apaga dados das fichas que já existem
- [ ] **SHEET-11**: Mestre importa e exporta modelos de ficha em arquivo JSON

### Cena e segredos do mestre

- [ ] **GM-01**: Mestre define a cena atual (onde, quando, quem está, o que está em jogo), visível para todos
- [ ] **GM-02**: Mestre anota a parte secreta da cena (perigos, dificuldades) que só ele vê
- [ ] **GM-03**: Mestre registra NPCs, lugares e itens com um lado público e um lado secreto
- [ ] **GM-04**: Mestre revela um segredo para um jogador ou para todos
- [ ] **GM-05**: Mestre tem uma tela do mestre que reúne cena secreta, segredos e pedidos de teste pendentes
- [ ] **GM-06**: A mesa tem uma lista de linhas abertas (missões, mistérios, promessas), editada pelo mestre e visível aos jogadores

### Diário e pistas

- [ ] **JOUR-01**: Mestre escreve o resumo oficial da sessão, como rascunho, e publica para todos
- [ ] **JOUR-02**: Cada jogador escreve o próprio resumo complementar da sessão
- [ ] **JOUR-03**: Jogador tem um caderno de pistas privado
- [ ] **JOUR-04**: Jogador compartilha uma anotação do caderno privado com o mestre; sem isso, o mestre não vê
- [ ] **JOUR-05**: O grupo tem um quadro de pistas compartilhado, e o jogador promove uma pista privada para ele (como cópia)
- [ ] **JOUR-06**: Mestre entrega uma pista ou documento direto no quadro do grupo

### Assíncrono

- [ ] **ASYNC-01**: Ao abrir a mesa, o participante vê a divisória do que não leu e um resumo "enquanto você estava fora"
- [ ] **ASYNC-02**: A mesa mostra "esperando por..." (de quem é a vez ou quem precisa responder)
- [ ] **ASYNC-03**: O servidor posta no canal do Discord da mesa um resumo agrupado das novidades, sem conteúdo do mestre
- [ ] **ASYNC-04**: Com o app minimizado na bandeja, o Windows mostra uma notificação de novidade na mesa

### Recursos de mesa

- [ ] **TOOL-01**: Painel do grupo mostra as barras de todas as personagens num lugar só
- [ ] **TOOL-02**: Mestre monta uma lista de iniciativa simples para o combate, sem automação de regras
- [ ] **TOOL-03**: A sessão zero registra as linhas e os véus da mesa, visíveis a todos
- [ ] **TOOL-04**: Jogador aciona um X-card anônimo e o mestre recebe o aviso sem saber quem foi

### App e distribuição

- [ ] **PLAT-01**: Amigo instala o app no Windows seguindo um guia em pt-BR (aviso do SmartScreen, Smart App Control)
- [ ] **PLAT-02**: O app se atualiza sozinho quando sai uma versão nova
- [x] **PLAT-03**: O mesmo app abre no navegador como plano B para quem não conseguir instalar
- [ ] **PLAT-04**: O link de convite abre o app direto na mesa, com o código digitado como alternativa
- [ ] **PLAT-05**: Visual acolhedor, com cara de jogo e tema por campanha, sem esconder controles necessários
- [x] **PLAT-06**: Todo texto visível ao usuário está em pt-BR
- [ ] **PLAT-10**: O app é confortável no celular (história na largura toda, sessões abertas pelo título), e as telas de carregando, vazias e de erro e os textos seguem um jeito só, no estilo do visual padrão; cada pessoa pode desligar as dicas
- [x] **PLAT-09**: Visual padrão Estrelas + Vela no app inteiro, com enfeites animados ligados por padrão que cada pessoa pode desligar

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### Mestre IA

- **AI-01**: Uma IA ocupa o assento de mestre usando a chave de API de quem abre a mesa
- **AI-02**: O mestre IA usa os mesmos comandos do mestre humano (narrar, pedir teste, rolar em segredo, revelar), e todo número vem dos dados do servidor
- **AI-03**: O mestre IA responde aos jogadores no assíncrono, agrupando as ações pendentes num turno, com teto de gasto por mesa
- **AI-04**: A IA rascunha o resumo da sessão para o mestre revisar
- **AI-05**: A IA ajuda a criar modelos de ficha (via MCP), sempre com a opção de criar sem IA

### Dados

- **DICE-07**: Rolagem cega (o jogador rola e só o mestre vê o resultado)
- **DICE-08**: Opção da mesa para mostrar "o mestre rolou algo em segredo"

### Fichas e campanha

- **SHEET-12**: Mestre cria a ficha e entrega pronta para um jogador
- **CAMP-01**: Exportar a campanha inteira num arquivo (backup)
- **CAMP-02**: Retratos de personagens e imagens de cena
- **CAMP-03**: Hierarquia saga > campanha > sessões, como no vault, com segredos do mestre e fichas separados por saga
- **FEED-09**: Autor apaga a própria mensagem de texto, que fica marcada como apagada

### Plataforma

- **PLAT-07**: App mobile (Tauri) a partir do mesmo frontend
- **PLAT-08**: Importar conteúdo do vault Obsidian (sistemas, campanha)

### Acessibilidade

Update de acessibilidade pedido pela autora em 2026-12-25; pode ser adiantado para a Phase 5 (SEED-005).

- **A11Y-01**: Quem usa o formato Pixel pode trocar a fonte pixelada pela fonte comum, sem perder o resto do tema
- **A11Y-02**: A pessoa pode usar uma fonte amigável para dislexia em qualquer formato

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| Mapa de batalha, tokens, névoa, iluminação | É uma mesa narrativa (teatro da mente); mapa é o caminho para virar um clone do Roll20/Foundry |
| Linguagem de script ou macro nos modelos de ficha | Modelo é dado, não código; script explode o escopo e abre risco de segurança |
| Automação de regras (o app aplicar regras do sistema sozinho) | Cada sistema é diferente; o mestre decide, o app só rola e registra |
| Voz e vídeo embutidos | O grupo usa Discord para isso |
| Mesa pública, busca de grupo, marketplace de conteúdo | Uso só entre amigos |
| Editor de ficha arrastar-e-soltar em tela livre | Editor de formulário cobre o necessário com uma fração do esforço |
| Edição colaborativa em tempo real (CRDT) | Desnecessário para o tamanho do grupo |
| Supabase | Decisão da autora (plano grátis, RLS, aprender outra stack) |
| Assinatura de código paga, publicação em loja | Uso entre amigos e portfólio |
| Migrar a campanha Sala Escura | Continua no vault, jogada pelo Claude Code |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| ACCS-01 | Phase 4 | Pending |
| ACCS-02 | Phase 1 | Complete |
| ACCS-03 | Phase 1 | Complete |
| ACCS-04 | Phase 1 | Complete |
| ACCS-05 | Phase 2 | Complete |
| ACCS-06 | Phase 2 | Complete |
| ACCS-07 | Phase 1 | Complete |
| ACCS-08 | Phase 3.1 | Pending |
| ACCS-09 | Phase 3.1 | Pending |
| ACCS-10 | Phase 3.1 | Pending |
| ACCS-11 | Phase 3 | Pending |
| FEED-01 | Phase 1 | Complete |
| FEED-02 | Phase 1 | Complete |
| FEED-03 | Phase 2 | Complete |
| FEED-04 | Phase 2 | Complete |
| FEED-05 | Phase 2 | Complete |
| FEED-06 | Phase 2 | Complete |
| FEED-07 | Phase 1 | Complete |
| FEED-08 | Phase 2 | Complete |
| FEED-10 | Phase 2.1 | Pending |
| FEED-11 | Phase 2.1 | Pending |
| FEED-12 | Phase 2.4 | Pending |
| DICE-01 | Phase 3 | Pending |
| DICE-02 | Phase 3 | Pending |
| DICE-03 | Phase 3 | Pending |
| DICE-04 | Phase 3 | Pending |
| DICE-05 | Phase 3 | Pending |
| DICE-06 | Phase 3 | Pending |
| DICE-09 | Phase 3 | Pending |
| DICE-10 | Phase 3 | Pending |
| DICE-11 | Phase 3 | Pending |
| DICE-12 | Phase 3 | Pending |
| SHEET-01 | Phase 4 | Pending |
| SHEET-02 | Phase 4 | Pending |
| SHEET-03 | Phase 4 | Pending |
| SHEET-04 | Phase 4 | Pending |
| SHEET-05 | Phase 4 | Pending |
| SHEET-06 | Phase 4 | Pending |
| SHEET-07 | Phase 4 | Pending |
| SHEET-08 | Phase 4 | Pending |
| SHEET-09 | Phase 5 | Pending |
| SHEET-10 | Phase 5 | Pending |
| SHEET-11 | Phase 5 | Pending |
| GM-01 | Phase 6 | Pending |
| GM-02 | Phase 6 | Pending |
| GM-03 | Phase 6 | Pending |
| GM-04 | Phase 6 | Pending |
| GM-05 | Phase 6 | Pending |
| GM-06 | Phase 6 | Pending |
| JOUR-01 | Phase 7 | Pending |
| JOUR-02 | Phase 7 | Pending |
| JOUR-03 | Phase 7 | Pending |
| JOUR-04 | Phase 7 | Pending |
| JOUR-05 | Phase 7 | Pending |
| JOUR-06 | Phase 7 | Pending |
| ASYNC-01 | Phase 7 | Pending |
| ASYNC-02 | Phase 7 | Pending |
| ASYNC-03 | Phase 7 | Pending |
| ASYNC-04 | Phase 7 | Pending |
| TOOL-01 | Phase 4 | Pending |
| TOOL-02 | Phase 6 | Pending |
| TOOL-03 | Phase 6 | Pending |
| TOOL-04 | Phase 6 | Pending |
| PLAT-01 | Phase 3 | Pending |
| PLAT-02 | Phase 3 | Pending |
| PLAT-03 | Phase 1 | Complete |
| PLAT-04 | Phase 3 | Pending |
| PLAT-05 | Phase 5 | Pending |
| PLAT-06 | Phase 1 | Complete |
| PLAT-09 | Phase 2.2 | Complete |
| PLAT-10 | Phase 2.3 | Pending |

**Coverage:**

- v1 requirements: 71 total
- Mapped to phases: 71
- Unmapped: 0 ✓

**Mapping notes:**

- PLAT-09 (inserted Phase 2.2) was added by the author on 2026-12-25, after sketch 001. PLAT-07 and PLAT-08 are v2, so the v1 numbering continues at PLAT-09. PLAT-05 (theme per campaign) stays in Phase 5.
- FEED-12 (inserted Phase 2.4) was added on 2026-12-30, after the test of Phase 2.1 with a friend.
- PLAT-10 (inserted Phase 2.3) was added on 2026-12-27, when the author split Phase 2.1 in two.
- FEED-10 and FEED-11 (inserted Phase 2.1) and DICE-12 (Phase 3) were added by the author on 2026-12-24, after the Phase 3 discussion. FEED-09 is v2, so the v1 numbering continues at FEED-10.
- DICE-09, DICE-10, DICE-11 and ACCS-11 were added by the author in the Phase 3 discussion (2026-12-24). DICE-07 and DICE-08 are v2, so the v1 numbering continues at DICE-09. DICE-11 is the last plan of Phase 3 and may move to the next phase; no success criterion depends on it.
- ACCS-01 is mapped to Phase 4 because its literal condition (create the table *with the system's sheet template*) is only verifiable once the built-in templates exist; Phases 1-3 create tables with a name only.
- PLAT-03, PLAT-05 and PLAT-06 are constraints: they are owned by the mapped phase and must stay true in every later phase.

---
*Requirements defined: 2026-12-15*
*Last updated: 2026-12-24 after Phase 3 discussion (DICE-09..12 and ACCS-11 added to Phase 3, FEED-10 and FEED-11 to the inserted Phase 2.1)*
