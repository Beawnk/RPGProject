# Phase 2: Feed completo e segredos por assento - Context

**Gathered:** 2026-12-17
**Status:** Ready for planning (rodar `/gsd-ui-phase 2` antes do `/gsd-plan-phase 2`: D-06, D-10 e D-13 dependem dele)

<domain>
## Phase Boundary

O feed vira a conversa completa da mesa. Cada assento recebe só o que pode ver, e isso vale para sussurros entre quaisquer participantes, sempre lidos pelo mestre. O OOC ganha um painel próprio. O autor edita a própria mensagem e todos veem a marca "editada" e a versão anterior. A história se divide em capítulos ("Sessão N"), cada um um chat separado que o mestre abre e encerra. Nada se perde quando a conexão cai, o notebook dorme ou o servidor reinicia. E o mestre gera um código que recupera o assento de alguém num aparelho novo.

Requisitos: ACCS-05, ACCS-06, FEED-03, FEED-04, FEED-05, FEED-06, FEED-08.

Fora desta fase (não planejar aqui): dados e rolagens (Fase 3), deep link `rpgmesa://` (Fase 3), sistema de contas com e-mail, senha, Discord e Google (fase nova depois da Fase 3, ver `<deferred>`), divisória de não lidas e "enquanto você estava fora" (Fase 7, ASYNC), diário da sessão e o OOC fora do diário (Fase 7, JOUR), segredos do mestre em NPCs e cena (Fase 6).

</domain>

<decisions>
## Implementation Decisions

### Sussurro (FEED-04, ACCS-06)
- **D-01:** **Qualquer participante sussurra para qualquer outro**: mestre para jogador, jogador para o mestre e jogador para jogador. O uso que a autora tem em mente é a conversa privada entre duas ou mais personagens que o resto do grupo não pode ouvir. **O mestre sempre lê todos os sussurros**, mesmo os que não são para ele. Quando quem escreve é jogador, a caixa de texto avisa que o mestre também vê, para ninguém achar que o mestre está de fora. (A autora primeiro escolheu "só mestre e jogador" e mudou para esta regra no fim da discussão.) — **Reversibility:** costly — o público fica gravado em cada evento (`audience`). Mudar a regra depois exige migrar eventos já guardados e rever o teste de vazamento.
- **D-02:** O sussurro vai para **um ou vários destinatários** de uma vez (grupo dividido). Quem recebe vê a lista de destinatários ("sussurro para Ana e Bia").
- **D-03:** Sussurro é um **destino, não um tipo**. Qualquer tipo de mensagem (narração, fala, ação, OOC) pode ir para "Todos" ou para "só Fulano(s)". Uma visão secreta é uma narração sussurrada, e uma pergunta de regra é um OOC sussurrado. O feed marca o sussurro e para quem ele foi.
- **D-04:** A autora **aceita** que um jogador perceba, pelos buracos na numeração (`seq`), que existiu algo que ele não recebeu. Isso não aparece na tela, só nas ferramentas de desenvolvedor, e nunca mostra o conteúdo. Fica uma numeração única por mesa, e a recuperação usa `headSeq`, nunca a busca de buracos.

### OOC (FEED-03)
- **D-05:** O OOC é escrito num **painel separado** do feed da história, uma conversa da mesa como o canal off-topic de um servidor do Discord, e não um modo a mais no seletor de tipo. O painel tem visual mais discreto que a história. Qualquer participante escreve nele, o mestre também.
- **D-06:** Como o painel fica em relação ao feed (lado a lado, aba, gaveta, tela estreita) **é decidido pelo `/gsd-ui-phase 2`**, com pesquisa de apps parecidos. O planner não inventa esse layout. Regra fixa: o painel mostra quando chegou OOC novo que a pessoa ainda não viu.
- **D-07:** O painel OOC tem o mesmo **"para: Todos / só Fulano(s)"** do feed, com as regras de sussurro de D-01 a D-03 (inclusive a de o mestre ler tudo).
- **D-08:** O painel OOC **fica fora dos capítulos**: é uma conversa só para a mesa inteira, sem divisória de sessão, e aceita mensagens com ou sem capítulo aberto.

### Edição (FEED-05)
- **D-09:** O autor **só edita** a própria mensagem de texto. Apagar mensagem não entra nesta fase (ver `<deferred>`). Rolagens (Fase 3) não podem ser editadas nem apagadas.
- **D-10:** **Todos veem a versão anterior**: além da marca "editada", qualquer um que recebeu a mensagem pode abrir o histórico dela. O histórico segue o público da mensagem original: o de um sussurro só aparece para quem recebeu o sussurro e para o mestre (o mesmo `visibleTo`). Como o histórico se abre na tela é decisão do UI-SPEC.
- **D-11:** **Sem prazo para editar**. No assíncrono a pessoa volta dias depois para corrigir, e a marca e o histórico protegem a mesa.
- **D-12:** A edição muda **só o texto**. Tipo e destino da mensagem ficam como estavam, porque mudar o destino de uma mensagem já enviada mostraria ou esconderia algo que as pessoas já viram. A edição é um **evento novo** no log (ex.: `message.edited` apontando para o `seq` original), nunca uma alteração no evento antigo, para a recuperação por `headSeq` continuar correta (`.planning/research/ARCHITECTURE.md`, anti-pattern "mutate in place").

### Capítulos (FEED-06)
- **D-13:** **Cada capítulo é um chat separado.** O feed da história mostra um capítulo por vez, e um seletor lista os capítulos ("Sessão 1", "Sessão 2: O porão"…). Abrir um capítulo novo começa um chat limpo. Ao abrir a mesa, a pessoa cai no capítulo aberto. Se nenhum estiver aberto, cai no último encerrado, só para leitura, com o aviso de que o mestre ainda não abriu a próxima sessão. A cara do seletor e das telas fica para o UI-SPEC. — **Reversibility:** costly — o feed por capítulo define a leitura (snapshot, paginação, recuperação) e a tela da mesa. Voltar a um feed contínuo mexe nos dois lados.
- **D-14:** Nome: o app **numera sozinho** ("Sessão 3") e o mestre pode dar um **título opcional** ("Sessão 3: O porão"), como no vault.
- **D-15:** **Mensagens da história só com capítulo aberto.** Sem capítulo aberto, o feed da história é só leitura: a caixa de texto explica por quê, e o mestre vê o botão para abrir a próxima sessão. O painel OOC continua livre (D-08). Mesa nova começa sem capítulo, e o mestre abre a "Sessão 1".
- **D-16:** **Um capítulo aberto por vez.** Abrir o próximo encerra o atual sozinho. O mestre pode **reabrir o último encerrado** enquanto nenhum outro foi aberto depois dele.
  - **Ideia adiada (autora, 2026-12-17):** desfazer "abrir a próxima". Se o mestre se arrepender e ninguém tiver escrito na sessão nova, ele apaga a sessão recém-aberta e reabre a anterior. Fica para depois, fora desta fase.
  - **Emenda da autora (2026-12-17, no /gsd-ui-phase 2):** os dois caminhos existem, em lugares diferentes. "Encerrar sessão" fica no menu "⋯" do cabeçalho da mesa (onde também passa a ficar "Convidar"). "Abrir Sessão {n+1}" fica no rodapé da lista de sessões e funciona com uma sessão aberta, depois de uma confirmação que avisa que a atual vai ser encerrada. Detalhes em `02-UI-SPEC.md` (seções "Menu ⋯ da mesa" e "Trilho e lista de sessões").
- **D-17:** Sussurros pertencem ao capítulo em que foram enviados (aparecem no chat daquele capítulo, filtrados por `visibleTo`).
- **D-18:** As mensagens da história das mesas criadas na Fase 1, que nasceram sem capítulo, entram numa **"Sessão 1" já encerrada**. **Todos os dados atuais são de teste e podem ser descartados a qualquer momento** (decisão da autora, 2026-12-17): até a v1 ficar pronta não há jogo de verdade no servidor. Então, se migrar der mais trabalho que vale, o planner pode zerar as mesas de teste em vez de migrar. A migração de schema continua obrigatória, mas preservar dados não é. Zerar é ação visível para a autora e pede o ok dela antes.
- **D-19:** Abrir, encerrar, reabrir e dar título são **comandos do servidor** que só o assento `gm` pode chamar (`can` no `core`), e um assento sem interface (mestre IA do v2) pode chamar os mesmos comandos.

### Recuperar assento (ACCS-05)
- **D-20:** O mestre gera um **código de recuperação para um assento específico** da mesa dele. Ele recupera **só aquele assento**, nunca as outras mesas da pessoa, e assim um mestre não consegue assumir alguém numa mesa que não é dele.
- **D-21:** O código tem o **mesmo formato do convite** (6 caracteres, `K7M-3QX`, alfabeto sem caracteres ambíguos), é digitado na **mesma tela de "entrar com código"** (o iniciante não procura outra tela), vale **uma vez**, por **24 horas**, e o mestre pode cancelar.
- **D-22:** Nesta fase o código **move** o assento para o aparelho novo, e o aparelho antigo perde o lugar. Se o antigo ainda existir, ao abrir a mesa ele vê em pt-BR que o lugar foi para outro aparelho. Vários aparelhos por pessoa ficam **só para a fase de contas** (confirmado pela autora em 2026-12-17); a Fase 2 não constrói vários aparelhos por assento.
- **D-23:** Assento duplicado: se a pessoa já tinha entrado de novo com o convite do grupo e ganhado um assento novo, **o assento antigo vence**. O aparelho fica com o assento antigo (o histórico dela), e o novo fica inativo e sai da lista de participantes. As mensagens que o assento novo mandou continuam no feed, com o nome.
- **D-24:** O critério 5 da fase vale para isto: no segundo computador, um participante iniciante recupera o próprio assento com o código do mestre, sem ajuda.

### Fundações técnicas desta fase (obrigações, vindas do roadmap e do review da Fase 1)
- **D-25:** Um único **`visibleTo(record, seat)`** puro no `packages/core`, aplicado em **todo** caminho de saída: envio ao vivo (broadcast), snapshot e leitura de capítulo, recuperação, histórico de edição, painel OOC. Corrige o achado **IN-02** do `01-REVIEW.md`: hoje `snapshot()` e `broadcast()` ignoram a coluna `audience`.
- **D-26:** **Teste automático de vazamento** no CI: para cada assento (mestre, destinatário, terceiro jogador), confere o que o servidor envia ao vivo e ao carregar o histórico, e garante que o terceiro não recebe sussurro, nem a versão anterior de um sussurro editado.
- **D-27:** Recuperação ao reconectar por **`headSeq`** (nunca procurando buracos no `seq`, por causa de D-04), sem duplicar nem pular eventos, depois de queda de rede, notebook suspenso ou servidor reiniciado. Edições e mudanças de capítulo chegam pelo mesmo caminho.
- **D-28:** Corrigir o achado **IN-03** do `01-REVIEW.md`: um `webSocketMessage` que fecha o socket que manda qualquer frame além do `"ping"` (comandos nunca vão pelo socket), para um assento não conseguir manter a sala acordada. Rever os outros IN-* do review que tocam o feed (IN-01, texto com caracteres de controle e bidi, que agora aparecem também em sussurros e histórico).
- **D-29:** O ROADMAP lista um **cursor de leitura por assento no servidor** como fundação desta fase. Ele serve ao aviso de OOC novo (D-06) e é a base da divisória de não lidas da Fase 7 (que não entra aqui).
- **D-30:** Não fechar a porta para a **hierarquia saga > campanha > sessões** (ver `<deferred>`). Hoje o capítulo é filho da mesa, e a mesa vai poder virar uma campanha dentro de uma saga sem refazer capítulos nem eventos. Não usar nomes ou chaves que presumam que a mesa é o nível mais alto.

### Decisões depois da pesquisa (autora, 2026-12-18; respostas às Open Questions do `02-RESEARCH.md`)
- **D-31:** **Migrar** as mesas de teste da Fase 1 (fecha a opção que D-18 deixava aberta). A migração v4 põe as mensagens da história numa "Sessão 1" encerrada, tudo em SQL, com teste que monta uma sala v3 antes. Não zerar mesas.
- **D-32:** **Mestre que perde o aparelho fica sem recuperação até a Fase 3.1** (contas). A Fase 2 gera código só para assento de jogador. O guia de instalação avisa, em pt-BR, que o mestre deve guardar o aparelho, porque ninguém consegue recuperar o lugar dele antes da 3.1.
- **D-33:** **Ausência muito longa:** a recuperação busca o que faltou de 200 em 200 eventos. Acima de cerca de 1.000 eventos, o app recarrega o capítulo aberto e a Conversa como quem acabou de abrir a mesa (vai para o fim), em vez de buscar tudo. Nada se perde: o resto aparece ao rolar para cima.
- **D-34:** A linha **"Fulano entrou na mesa"** (D-16 da Fase 1) aparece **só na Conversa (OOC)**, nunca no chat de um capítulo.
- **D-35:** O mestre **pode trocar o título** de um capítulo depois de aberto. É um comando de mestre como os de D-19.
- **D-36:** Na migração D-18/D-31, uma mesa que só tem eventos de sistema (criação, entrada) **começa sem capítulo**. A "Sessão 1" encerrada só nasce onde já havia mensagem da história.

### Claude's Discretion
- Tamanho dos blocos e paginação dentro de um capítulo longo: abre com as mensagens mais recentes e busca as anteriores ao rolar para cima.
- ~~Onde aparece a linha "Fulano entrou na mesa" (D-16 da Fase 1).~~ **Decidido pela autora (2026-12-18):** D-34.
- ~~Se o mestre pode trocar o título de um capítulo depois de aberto.~~ **Decidido pela autora (2026-12-18):** D-35.
- ~~Editar a própria mensagem num capítulo já encerrado: a leitura desta discussão é que continua possível.~~ **Decidido pela autora (2026-12-17, no /gsd-ui-phase 2):** não dá para editar em capítulo encerrado, só depois de reabri-lo (D-16). O servidor recusa. A Conversa (fora dos capítulos, D-08) continua editável. Ver `02-UI-SPEC.md`, "Edição".
- O que acontece com o nome quando o código de recuperação é usado num aparelho que ainda não tem identidade, e como a lista "Minhas mesas" do Directory acompanha a mudança de aparelho.
- ~~Se a migração D-18 cria a "Sessão 1" também em mesas que só têm eventos de sistema (criação, entrada).~~ **Decidido pela autora (2026-12-18):** D-36.
- Formato exato dos eventos novos (`message.edited`, `chapter.opened/closed/reopened`, OOC) e da versão do protocolo do socket.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Escopo e requisitos
- `.planning/ROADMAP.md` §"Phase 2: Feed completo e segredos por assento": objetivo, 5 critérios de sucesso, fundações (`visibleTo` único, teste de vazamento no CI, recuperação por `headSeq`, cursor de leitura no servidor)
- `.planning/ROADMAP.md` §"Cross-cutting Rules": teste em dois computadores + iniciante sem ajuda, mestre como assento, regras no `core`, PLAT-03/05/06 continuam valendo
- `.planning/REQUIREMENTS.md`: texto de ACCS-05, ACCS-06, FEED-03, FEED-04, FEED-05, FEED-06, FEED-08 (e ACCS-03, que a fase de contas vai mudar, ver `<deferred>`)
- `.planning/PROJECT.md`: Core Value, restrições e Key Decisions

### Fase anterior
- `.planning/phases/01-mesa-ao-vivo/01-CONTEXT.md`: decisões que continuam valendo (texto puro D-10, limite de 8.000 caracteres D-12, um mestre D-23, convite D-17 a D-19, presença D-14)
- `.planning/phases/01-mesa-ao-vivo/01-REVIEW.md` §Info: IN-01, IN-02 e IN-03, a corrigir nesta fase (D-25, D-28)
- `.planning/phases/01-mesa-ao-vivo/01-UI-SPEC.md`: sistema visual, anatomia do feed e compositor que esta fase estende; o feed sem paginação e sem virtualização ficou para a Fase 2
- `.planning/phases/01-mesa-ao-vivo/01-SECURITY.md`: ameaças fechadas na Fase 1 que o feed novo não pode reabrir

### Pesquisa do projeto
- `.planning/research/ARCHITECTURE.md`: log de eventos só de acréscimo, valores de `audience`, `visibleTo` em todo caminho de saída, recuperação por `headSeq`, cursor de leitura no servidor, `play_sessions` como capítulo, convite que religa um assento (`reclaim_membership_id`), anti-patterns (filtrar no cliente, mudar evento no lugar)
- `.planning/research/FEATURES.md`: sussurro, OOC discreto, edição com marca, recuperação de identidade sem e-mail
- `.planning/research/PITFALLS.md`: texto do usuário nunca como HTML, vazamento de dados do mestre

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `packages/core/src/events.ts`: `tableEventSchema`, `mergeEvents` (dedupe e ordem por `seq`) e `snapshotSchema`, que a recuperação e a paginação estendem
- `packages/core/src/messages.ts`: `postMessageSchema`, `messageTextSchema` (normalização + limite), `messageCounter`, `actionForMessageType`; o tipo OOC e o destino do sussurro entram aqui
- `packages/core/src/seats.ts`: `can(seat, action)` e `SeatAction`, que recebem as ações de capítulo, sussurro, edição e recuperação
- `packages/core/src/invite.ts` e as rotas `apps/server/src/http/routes/invites.ts`: formato, geração e status do código, reaproveitados pelo código de recuperação (D-21)
- `packages/core/src/protocol.ts`: `serverMessageSchema` versionado (`v: 1`), onde entram eventos de edição e capítulo
- `apps/desktop/src/features/composer/Composer.tsx`: compositor com seletor de tipo, que ganha o "para:" e serve de base ao compositor do painel OOC
- `apps/desktop/src/features/feed/*`: `FeedList`, `MessageItem`, `SystemLine`, `DayDivider`, `rows.ts`, `scroll.ts` (seguir a rolagem), base do chat por capítulo

### Established Patterns
- Comandos por HTTP com `clientCmdId` idempotente e eventos pelo WebSocket, nunca comandos no socket (`apps/server/src/rooms/TableRoom.ts`)
- Migrações versionadas em `apps/server/src/rooms/migrations.ts` (`TABLE_ROOM_MIGRATIONS`, `DIRECTORY_MIGRATIONS`), uma transação por versão; a coluna `events.audience` já existe (hoje sempre `'table'`)
- `seats.device_id` é `UNIQUE`: um assento, um aparelho (D-22 mantém isso)
- Regras no `core` com Vitest; slices do Redux Toolkit (`apps/desktop/src/store/tableSlice.ts`) são casca fina e chamam o `core`
- Texto visível centralizado em `apps/desktop/src/strings.ts` (pt-BR); dependência nova só com aprovação da autora

### Integration Points
- `TableRoom.snapshot()` e `TableRoom.broadcast()`: os dois caminhos que hoje ignoram `audience` e passam a usar `visibleTo` (D-25)
- `apps/desktop/src/services/socket.ts` e `api.ts`: reconexão (partysocket, 2 pongs perdidos, carência de 3 s) e o lugar da recuperação por `headSeq`
- `apps/desktop/src/routes/JoinScreen.tsx`: tela de "entrar com código", que também aceita o código de recuperação (D-21)
- `apps/server/src/rooms/Directory.ts` (`memberships`): precisa acompanhar o assento que muda de aparelho (D-22)

</code_context>

<specifics>
## Specific Ideas

- Sussurro entre jogadores serve para a cena em que duas ou mais personagens conversam em particular e o resto do grupo não pode ouvir; o mestre lê porque conduz a cena.
- "Cada capítulo é um chat novo e limpo" vem da preocupação da autora com um chat infinito numa campanha longa; no vault, as sessões já são notas separadas.
- O painel OOC é como o canal off-topic de um servidor do Discord, onde o grupo já joga.

</specifics>

<deferred>
## Deferred Ideas

### Mudança pedida no roadmap: sistema de contas (decisão da autora em 2026-12-17)
- **Fase nova, inserida logo depois da Fase 3**, porque o login social depende do deep link que chega na Fase 3. Aplicar com `/gsd-phase` (inserir a fase) e atualizar REQUIREMENTS/PROJECT; a discussão da Fase 2 **não** fez essas mudanças.
- Conta **obrigatória para entrar**, com **e-mail e senha** e opção de **entrar com Discord e com Google**. A identidade passa a ser da pessoa, com vários aparelhos ao mesmo tempo (o que a autora pediu para a recuperação, D-22).
- **Reverte o ACCS-03** ("entra só com nome, sem cadastro de e-mail e senha", hoje entregue) e a linha "Sistema de contas pesado (e-mail, senha, perfil)" do Fora de escopo do REQUIREMENTS. A autora decidiu sabendo que isso põe um cadastro na frente do amigo iniciante.
- **Não** precisa levar as identidades de aparelho que existem hoje para as contas: tudo até a v1 é teste e pode ser descartado (autora, 2026-12-17). A fase precisa resolver "esqueci a senha" (envio de e-mail = serviço e dependência novos, com aprovação da autora). Pontos a pesquisar: hash de senha no Worker (limite de CPU do plano grátis), OAuth do Google e do Discord pelo navegador do sistema com volta por deep link, e o que o código de recuperação do mestre (D-20 a D-23) vira quando todo mundo tiver conta.

### Outras ideias
- **Mestre gerar código para o próprio assento** (troca planejada de computador do mestre), opção B da pergunta 2 do `02-RESEARCH.md`. Rever na Fase 3.1, junto com as contas (D-32).
- **Hierarquia saga > campanha > sessões**, como no vault: separar segredos do mestre e fichas entre sagas. Fase futura; a Fase 2 só não pode impedir (D-30).
- **Apagar a própria mensagem de texto** (deixando a marca "mensagem apagada"): recurso novo, fora do FEED-05.

</deferred>

---

*Phase: 02-feed-completo-e-segredos-por-assento*
*Context gathered: 2026-12-17*
