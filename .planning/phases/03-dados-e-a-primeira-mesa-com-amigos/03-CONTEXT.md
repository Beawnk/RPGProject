# Phase 3: Dados e a primeira mesa com amigos - Context

**Gathered:** 2026-12-24
**Status:** Ready for planning (rodar `/gsd-ui-phase 3` antes do `/gsd-plan-phase 3`, e planejar só depois de as Fases 2 e 2.1 fecharem: a rolagem usa o formato de blocos criado na 2.1)

<domain>
## Phase Boundary

Os participantes rolam dados que o servidor decide, e todos leem o resultado num cartão em linguagem simples. O mestre rola em segredo e revela depois, e pede testes que o jogador resolve com um clique. Os amigos instalam o app no Windows por uma página do próprio site, o link de convite abre o app, e o app se atualiza sozinho.

Requisitos: DICE-01, DICE-02, DICE-03, DICE-04, DICE-05, DICE-06, DICE-09, DICE-10, DICE-11, DICE-12, ACCS-11, PLAT-01, PLAT-02, PLAT-04.

**Acréscimos da autora nesta discussão (já no REQUIREMENTS.md e no ROADMAP.md):** anular rolagem (DICE-09, D-15), dificuldade opcional na rolagem do mestre (DICE-10, D-24), teste resistido (DICE-11, D-25 a D-28), rolagem dentro da mensagem (DICE-12, D-41 a D-44) e levar o lugar do navegador para o app (ACCS-11, D-37).

Fora desta fase (não planejar aqui): ficha, bônus vindo da ficha e rolar clicando nela (Fase 4), contas (Fase 3.1), tela do mestre com a lista geral de pedidos pendentes (Fase 6, GM-05), notificações e bandeja (Fase 7), rolagem cega (DICE-07, v2) e aviso "o mestre rolou algo em segredo" (DICE-08, v2).

</domain>

<decisions>
## Implementation Decisions

### Como se rola sem ficha (DICE-01, DICE-03)
- **D-01:** Rolagem livre por um **painel de botões com a notação à vista**: dados (d4 a d20, d100), quantidade, bônus e "ficar com o maior/menor". Um campo mostra a notação montada e também aceita digitar.
- **D-02:** Os botões **montam** a rolagem, e só o botão **Rolar** rola. Nenhum clique em dado rola direto, porque uma rolagem não pode ser apagada.
- **D-03:** Uma expressão aceita **vários termos** somados ou subtraídos (`2d6+1d8+3`, `2d20kh1+1d4-1`). É a base que a Fase 4 usa. — **Reversibility:** costly — a gramática fica nas rolagens guardadas e nas ações de rolagem dos modelos de ficha da Fase 4.
- **D-04:** O campo **aceita e padroniza** formas alternativas: `3d20h` (vault), `3d20kh1`, maiúsculas e espaços. A tela mostra sempre a forma padrão (`3d20kh1`).
- **D-05:** Limites do `rolar.py`: até **100 dados** por rolagem, somando todos os termos, e até **1000 faces**.
- **D-06:** Motivo **opcional** ("Para quê?"). Com ele: "Ana rolou Luta". Sem ele: "Ana rolou 2d20".
- **D-07:** Dá para rolar **na história e na Conversa**. Na história vale a regra da sessão aberta (Fase 2, D-15). Na Conversa rola sem sessão, com cartão mais discreto.
- **D-08:** A rolagem **segue o "Para:"** do compositor (Fase 2, D-01 a D-03): pode ser sussurrada, e o mestre sempre vê. A tela avisa quando a rolagem não vai para todos.
- **D-09:** O painel mostra as **3 a 5 últimas rolagens** da pessoa naquela mesa, guardadas no aparelho. Clicar em uma preenche o painel; rolar continua sendo outro clique. Não há "rolar de novo" no cartão.

### Cartão e animação (DICE-02, DICE-06)
- **D-10:** O cartão mostra **tudo de cara, com hierarquia**: total grande, quem rolou e o motivo, cada dado (os descartados apagados), a conta em palavras ("ficou com o maior: 17") e a notação.
- **D-11:** Com muitos dados, aparecem os primeiros (até cerca de 10) e "ver todos (N)", que abre no próprio cartão.
- **D-12:** Animação **2D dentro do cartão**, cerca de 1 s, parando no valor que o servidor já decidiu. Sem dependência nova. Resultado e animação ficam separados no código, para uma animação 3D entrar no futuro sem mexer no servidor.
- **D-13:** A animação toca **uma vez, ao vivo, para todos que recebem a rolagem com a mesa aberta**. No histórico, ao abrir a mesa ou na recuperação depois de uma queda, o cartão já aparece parado.
- **D-14:** Destaque só para **20 e 1 em d20 que ficou na conta**: "20 natural" e "1 natural". O app não diz "crítico", porque isso depende do sistema. Sem som nesta fase.
- **D-15 (acréscimo):** O **mestre anula** qualquer rolagem, de jogador ou dele, com motivo opcional. O cartão continua no feed, marcado como "anulada pelo mestre", com o número legível. **Não se desfaz**, então pede confirmação. É um evento novo que aponta para a rolagem, nunca uma mudança nela, e só vale com a sessão da rolagem aberta. — **Reversibility:** costly — vira um tipo de evento do log guardado e do protocolo.

### Teste pedido pelo mestre (DICE-05)
- **D-16:** O **mestre monta** o teste: pessoa(s), nome do teste, dados com bônus (o mesmo painel) e dificuldade. O jogador resolve com um clique em **Rolar**.
- **D-17:** O jogador pode **ajustar só o bônus** antes de rolar, num controle secundário que não atrapalha o clique único. O cartão mostra os dois valores ("o mestre pôs +3, Ana mudou para +5"). O servidor valida o ajuste e guarda os dois. É a única parte da conta que vem do jogador, e só até a ficha da Fase 4.
- **D-18:** A dificuldade é guardada no servidor **antes** da rolagem e não muda depois. Em cada pedido o mestre escolhe **mostrar ou esconder**, e o app lembra a última escolha. Escondida, o jogador recebe só sucesso ou falha, e **o número não sai do servidor para nenhum jogador**, nem depois de rolar.
- **D-19:** **Igual ou maior** que a dificuldade é sucesso.
- **D-20:** O pedido vai para **um ou vários** jogadores, com o bônus de cada um. Cada pessoa resolve o seu quando puder. O pedido mostra uma linha por pessoa ("Ana: sucesso · Bia: esperando").
- **D-21:** O pedido **segue o "Para:"**. Normalmente todos veem o pedido e o resultado; sussurrado, só o mestre e a pessoa veem os dois.
- **D-22:** O pedido **não vence**. Fica até ser resolvido ou cancelado pelo mestre. **Encerrar a sessão cancela os pendentes** (abrir a próxima por cima também encerra).
- **D-23:** Para quem precisa rolar, o pedido aparece no feed **e fica fixo acima da caixa de texto** até resolver. É o que o critério 5 testa com um iniciante.
- **D-24 (acréscimo):** O mestre pode pôr uma **dificuldade opcional nas próprias rolagens** (NPC), e o cartão diz sucesso ou falha. Vale a mesma regra de mostrar ou esconder de D-18.

### Teste resistido (acréscimo da autora)
- **D-25:** Entra como **último plano da fase e pode sair**. Se atrasar, passa para a fase seguinte; os critérios de sucesso e a instalação pelos amigos não dependem dele. Nenhum outro plano pode depender deste.
- **D-26:** **Jogador contra NPC ou jogador contra jogador**. O mestre escolhe os dois lados: o NPC é rolado por ele, o jogador recebe o pedido com o botão Rolar.
- **D-27:** Totais iguais: o cartão diz **"empate"** e o mestre decide. O servidor nunca rola de novo sozinho.
- **D-28:** O total do NPC segue a regra da dificuldade: o mestre escolhe se aparece. Escondido, os jogadores recebem só quem ganhou, e o mestre pode revelar depois.

### Rolagem secreta e revelação (DICE-04)
- **D-29:** O painel do mestre tem a opção **"Rolar em segredo"**, que lembra a última escolha. A aparência do painel muda quando ela está ligada. Nenhum jogador recebe nada, nem um aviso.
- **D-30:** Revelar cria um **cartão novo no fim do feed**: "O mestre revelou uma rolagem feita às 21:14", com os mesmos dados e a hora original. Vai para todos e **anima** como uma rolagem ao vivo.
- **D-31:** Só dá para revelar **com a sessão da rolagem aberta**. Rolagem de sessão anterior fica para o futuro (ver `<deferred>`).

### Instalar, link e atualizar (PLAT-01, PLAT-02, PLAT-04)
- **D-32:** Uma tela **"Instalar o app" na versão web** baixa a versão mais nova (arquivo no GitHub Releases) e traz o guia passo a passo em pt-BR, com prints: SmartScreen, Smart App Control (bloqueia sem saída: jogar pelo navegador) e antivírus, com o caso do Kaspersky que põe o app em grupo restrito. O guia também avisa que quem mestra deve guardar o aparelho (Fase 2, D-32). O README aponta para essa tela.
- **D-33:** O link https do convite continua abrindo a tela de entrar com o código preenchido, e ganha **"Abrir no app"** e **"Instalar o app"** ao lado de entrar pelo navegador. O app nunca é aberto sozinho pela página. O código digitado continua funcionando.
- **D-34:** No app, o link mostra a **tela de entrar preenchida, com o nome da mesa, e a pessoa confirma**. Quem já é da mesa vai direto para ela. O conteúdo do link é entrada não confiável e nunca executa uma ação sozinho. Leitura do critério 4: "direto na mesa" vale para quem já é da mesa; quem chega agora confirma com um clique.
- **D-35:** O app **baixa a atualização em segundo plano** (ao abrir e de tempos em tempos) e mostra "Versão nova pronta · Reiniciar agora". Quem ignora recebe ao abrir de novo. Nunca reinicia sozinho com a mesa aberta.
- **D-36:** Quando a versão instalada não serve mais para o servidor, o app mostra **"Atualize para continuar"**, com o botão de atualizar e a saída pelo navegador. O servidor não mantém protocolos antigos. — **Reversibility:** one-way — o primeiro instalador dos amigos já precisa reconhecer essa recusa; quem instalar um sem isso não tem como aprender depois.
- **D-45 (acréscimo; autora, 2026-12-28, no planejamento da Fase 2.1):** A D-36 vale também para o **navegador**. Quando a página aberta é de uma versão que o servidor não aceita mais, ela **pede para recarregar a página**, em vez de mostrar "Não foi possível reconectar. Verifique sua internet.", porque a internet não é o problema. O texto final é pesquisado antes, como todo texto do app. Só vale para as trocas de versão **depois** desta fase: uma página que já estava aberta antes não aprende o aviso novo.
- **D-37 (acréscimo):** **"Abrir no app" leva o lugar** que a pessoa já tem naquela mesa pelo navegador, sem o mestre gerar código. Vale também para o mestre. O lugar **muda** de aparelho, com a regra da Fase 2 (D-22: um lugar, um aparelho); o navegador passa a mostrar que o lugar foi para outro aparelho. Manter pequeno e reaproveitar a recuperação da Fase 2, porque as contas da Fase 3.1 substituem isso.
- **D-38:** O **nome do app muda antes do primeiro instalador para amigos**. A autora escolhe; é um checkpoint humano, e o resto da fase anda sem esperar. O identificador `dev.bea.rpgproject` não muda. **Mudou em 2026-12-28 (autora, D-46 e D-47 do `02.3-CONTEXT.md`):** o esquema do link e o endereço do servidor mudam junto com o nome, em vez de ficarem `rpgmesa`; as mesas e contas de hoje são de teste e podem ser zeradas. Guardados até agora: Neverie e Luceverie (2026-12-30). — **Reversibility:** one-way — depois que os amigos instalarem, trocar o nome pode deixar duas instalações no computador deles (a pesquisa confirma com o NSIS do Tauri), e o esquema do link fica registrado no Windows deles.
- **D-39:** A atualização é **assinada no GitHub Actions**, com a chave e a senha como segredos do repositório. Muda a D-28 da Fase 1 ("sem segredo no CI") só para isso; o deploy do Worker continua manual. Antes da primeira versão, a autora guarda uma cópia da chave e da senha num gerenciador de senhas, fora do repositório e dos vaults (checkpoint humano). — **Reversibility:** one-way — a chave pública vai dentro de cada app instalado; perder a privada obriga todos a reinstalar à mão.
- **D-40:** Uma tag gera um **rascunho** no GitHub Releases. A autora confere no VirusTotal, testa e publica à mão. Os apps instalados só enxergam a versão depois disso.

### Rolagem dentro da mensagem (DICE-12; autora, 2026-12-24, depois da discussão)
- **D-41:** A rolagem é **um tipo de bloco** da mensagem da Fase 2.1. Pode ir **junto com blocos de texto** ou **sozinha** (o Rolar do painel, D-02). O "+" do compositor ganha "rolagem": para o jogador, ao lado de ação e fala; para o mestre, com blocos de narração; na Conversa, só rolagem com o texto. — **Reversibility:** costly — define como a rolagem é guardada e como anular, revelar e editar a encontram.
- **D-42:** Numa mensagem com rolagem, o servidor rola **quando a mensagem é enviada**, grava texto e resultado juntos num evento só, e um reenvio devolve a mesma mensagem com os mesmos dados. Quem escreve não vê o resultado antes de enviar.
- **D-43:** Depois do resultado, o autor **edita o texto, nunca a rolagem**. A marca "editada" e as versões mostram se a intenção mudou depois do dado.
- **D-44:** O "Para:" é da **mensagem inteira**. A rolagem secreta do mestre (D-29) é sempre separada, nunca um bloco de uma mensagem que os jogadores recebem.

### Claude's Discretion
- Quantas rolagens cabem numa mensagem.
- Gerador aleatório, gramática interna, formato dos eventos e das tabelas, e quando subir a versão do protocolo.
- Mensagens de erro da notação inválida (em pt-BR, dizendo o que corrigir e com um exemplo).
- Mudar um pedido de teste é cancelar e pedir de novo. Um teste cuja rolagem foi anulada pode ser pedido outra vez.
- Pedido de teste e teste resistido só existem na história; a Conversa tem só rolagem livre.
- O que acontece com um pedido pendente quando o lugar muda de aparelho (acompanha o lugar) ou fica inativo (é cancelado).
- Como revelar uma rolagem secreta que já foi anulada: ou não se revela, ou aparece anulada.
- Proteções da passagem de lugar de D-37: código de uso único e vida curta (minutos), confirmação no app antes de mudar, nunca em log. Se o app já tiver um lugar na mesma mesa, partir da regra D-23 da Fase 2.
- Intervalo de verificação da atualização, e como o servidor avisa que a versão ficou velha.

### Obrigações técnicas que as decisões criam
- **Um registro pode ter partes que só o mestre vê.** `visibleTo` decide por evento inteiro, e D-18, D-24 e D-28 escondem um **campo** (a dificuldade, o total do NPC) de quem recebe o resto. O número escondido não pode ir no evento que os jogadores recebem, em nenhum caminho (ao vivo, snapshot, páginas, recuperação).
- **Falta um público "só o mestre".** Hoje `Audience` é `table` ou `whisper` com 1 a 6 destinatários, sem o autor. Uma rolagem secreta do mestre não cabe em nenhum dos dois.
- **A recusa por versão precisa chegar à tela com o motivo** (D-36 e D-45). A Fase 2.1 (plano 02) recusa a versão antiga na abertura do WebSocket com o mesmo 401 `ticket_invalid` de um ingresso errado, e o navegador não mostra à página por que a abertura falhou. A pesquisa desta fase escolhe por onde o motivo chega, no app e no navegador.
- O teste de vazamento da Fase 2 ganha os cenários: rolagem secreta, rolagem e teste sussurrados, dificuldade escondida e total escondido do NPC.
- Cada rolagem tem identidade própria: uma mensagem pode ter mais de uma, então anular, revelar e responder a um pedido apontam para a rolagem, não só para o `seq` da mensagem.
- Blocos de rolagem e pedidos nunca são editáveis; o servidor recusa uma edição que mexa neles.
- Reenvio com o mesmo `clientCmdId` devolve a rolagem já guardada (DICE-03). Dois cliques em Rolar no mesmo pedido, até com ids diferentes, também geram uma rolagem só.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Escopo e requisitos
- `.planning/ROADMAP.md` §"Phase 3: Dados e a primeira mesa com amigos": objetivo, 5 critérios, fundações, research flag e o lembrete para a UI-SPEC
- `.planning/ROADMAP.md` §"Cross-cutting Rules": teste em dois computadores com iniciante, mestre como assento, regras no `core`
- `.planning/REQUIREMENTS.md`: DICE-01 a DICE-06, DICE-09 a DICE-12, ACCS-11, PLAT-01, PLAT-02, PLAT-04; DICE-07 e DICE-08 (v2, fora)
- `.planning/PROJECT.md`: Core Value, restrições e Key Decisions

### Fases anteriores
- `.planning/phases/02.1-mensagens-em-blocos-e-respostas/02.1-CONTEXT.md`: formato de blocos (D-01 a D-06) e respostas, base de D-41 a D-44
- `.planning/phases/02-feed-completo-e-segredos-por-assento/02-CONTEXT.md`: D-01 a D-03 (sussurro e destino), D-04 (buracos no `seq`), D-08, D-12, D-15, D-19, D-20 a D-23 (recuperar lugar), D-25 a D-27 (`visibleTo`, vazamento, `headSeq`), D-32
- `.planning/phases/02-feed-completo-e-segredos-por-assento/02-UI-SPEC.md`: anatomia do feed, compositores, "Para:", §"Opções de mensagem"
- `.planning/phases/01-mesa-ao-vivo/01-CONTEXT.md`: D-20 (link do convite), D-21 (endereço do servidor), D-26 (identidade do app), D-28 (deploy manual), D-29 (versões fixadas)
- `.planning/phases/01-mesa-ao-vivo/01-DEPENDENCIES.md`: formato de aprovação das dependências

### Pesquisa do projeto
- `.planning/research/ARCHITECTURE.md` §"Hidden and revealable rolls" e fluxos de rolagem e pedido: evento de revelação, dificuldade guardada antes, ações do mestre como comandos que a IA do v2 também chama. A opção `rollsTeaser` de lá é a DICE-08, fora desta fase
- `.planning/research/PITFALLS.md` §Pitfall 1, 2, 6 e 7: vazamento de segredo, dados forjáveis, instalador sem assinatura, chave do atualizador
- `.planning/research/FEATURES.md` §"C. Dice": cartão em linguagem simples
- `.planning/seeds/SEED-002-inspiracao-quest-portal-features-e-design.md`: referência de mercado para a UI dos dados

### Fora do repositório
- `S:/Documentos/Anotações/Obsidian/Work/Utils/scripts/rolar.py`: gramática e limites de origem, a portar para o `core` (o roadmap pede)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `packages/core/src/visibility.ts` (`visibleTo`, `validateRecipients`, `Audience`): filtro de rolagens e pedidos; precisa do público "só o mestre"
- `packages/core/src/events.ts` (`eventTypeSchema`, `tableEventSchema`, `NOT_IN_PAGES`): o evento só tem `body` de texto; uma rolagem precisa de conteúdo estruturado
- `packages/core/src/edits.ts` (`applyEdits`, `EDITABLE_TYPES`): modelo de "evento que muda como outro é mostrado", que serve para anular
- `packages/core/src/seats.ts` (`can`): recebe as ações novas (rolar, rolar em segredo, revelar, anular, pedir teste)
- `packages/core/src/recovery.ts` e `TableRoom.redeemCode`: base da passagem de lugar (D-37); hoje só cobrem lugar de jogador e código do mestre
- `apps/desktop/src/features/whisper/RecipientPicker.tsx`: o "Para:" que o painel de dados reaproveita
- `apps/desktop/src/features/composer/Composer.tsx` e `features/conversation/ConversationComposer.tsx`: os dois lugares onde o painel de dados abre
- `apps/desktop/src/features/feed/rows.ts`, `FeedItem.tsx` e `MessageActions.tsx`: linhas do feed e lugar das opções de uma mensagem
- `apps/desktop/src/routes/JoinScreen.tsx` (`/entrar/:code`): recebe os botões de D-33 e é o destino do link no app (D-34)
- `apps/desktop/src/services/prefs.ts`: preferências por aparelho (últimas rolagens, "em segredo", mostrar dificuldade)

### Established Patterns
- Comando por HTTP com `clientCmdId`, evento pelo WebSocket. Eventos só saem da sala por `fanOutEvents` e `readVisible` (`apps/server/src/rooms/TableRoom.ts`)
- Toda leitura nova entra em `READ_PATHS` (`apps/server/test/helpers.ts`), que alimenta o teste de vazamento
- Migrações publicadas estão congeladas: o que esta fase precisar vai numa **versão nova**, depois da que a Fase 2.1 criar (`apps/server/src/rooms/migrations.ts`)
- O cliente **ignora em silêncio** frames que não reconhece (`services/socket.ts`, protocolo `v: 2`). Um app instalado antigo perderia eventos sem saber, e é por isso que D-36 existe
- Texto visível em `apps/desktop/src/strings.ts`; versões fixadas (`npm run check:pins`)

### Integration Points
- `apps/desktop/src-tauri/tauri.conf.json`, `Cargo.toml`, `src/lib.rs` e `capabilities/default.json`: hoje sem nenhum plugin; entram o atualizador, o link e a instância única. **Toda dependência nova passa pela aprovação da autora antes**
- `.github/workflows/ci.yml`: hoje gera o instalador como artefato, sem segredos; ganha o fluxo de release por tag
- `apps/desktop/src/platform/`: interface `tauri | browser`, onde entram link recebido e atualização
- `apps/desktop/src/routes/router.tsx`: rota nova da tela "Instalar o app"
- `README.md` §"Aviso para Windows" e §"Aviso para quem mestra": textos que o guia substitui ou aponta

</code_context>

<specifics>
## Specific Ideas

- Cartão que a autora escolheu, como referência de conteúdo (o visual é da UI-SPEC):
  ```
  ┌─ Ana rolou Luta ──────── 21:14 ─┐
  │   20     [17]  (4)   +3         │
  │          ficou com o maior: 17  │
  │   2d20kh1+3                     │
  └─────────────────────────────────┘
  ```
- Dificuldade aberta ou escondida por pedido vem do vault: aberta fora de combate, secreta em combate.
- **Menu de opções da mensagem:** nasce na Fase 2.1, com Responder. Anular (D-15) entra nele.

</specifics>

<deferred>
## Deferred Ideas

- **Revelar uma rolagem de sessão anterior** na sessão aberta agora, dizendo de qual veio (autora: "B pro futuro", D-31).
- **Jogador ajustar também os dados** do teste, não só o bônus (autora: "B pro futuro", D-17).
- **Dados 3D por cima da mesa** (D-12): exige biblioteca aprovada; o servidor não muda.
- **Som dos dados**, com botão de silenciar e volume.
- **Testes em que se tira por baixo** (rolar menos que o atributo): Fase 4, quando o modelo de ficha diz como comparar.
- **Lista geral de pedidos pendentes** do mestre: já é o GM-05, Fase 6.

</deferred>

---

*Phase: 03-dados-e-a-primeira-mesa-com-amigos*
*Context gathered: 2026-12-24*
