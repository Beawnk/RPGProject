# Phase 1: Mesa ao vivo - Context

**Gathered:** 2026-12-15
**Status:** Ready for planning (rodar `/gsd-ui-phase 1` antes do `/gsd-plan-phase 1`: D-05 e D-15 dependem dele)

<domain>
## Phase Boundary

O mestre cria uma mesa só com o nome, gera um convite (código e link) que expira e pode ser revogado, um amigo entra só com o código e um nome de exibição, e os dois trocam narração (mestre) e ação/fala (jogador) ao vivo, vendo quem está online, um no app Tauri instalado (build de produção) e outro na versão web, ambos no servidor publicado. Todo texto visível em pt-BR.

Requisitos: ACCS-02, ACCS-03, ACCS-04, ACCS-07, FEED-01, FEED-02, FEED-07, PLAT-03, PLAT-06.

Fora desta fase (não planejar aqui): sussurro, OOC, edição, capítulos, recuperação completa após reconexão e paginação (Fase 2); dados e deep link `rpgmesa://` (Fase 3); ficha, nome da personagem e escolha de modelo ao criar a mesa (Fase 4).

</domain>

<decisions>
## Implementation Decisions

### Frontend (decisão de projeto, tomada nesta discussão)
- **D-01:** O frontend é **React** (não Vue). Substitui a restrição "frontend Vue 3 (`<script setup>`, Pinia)" do PROJECT.md, do `.claude/CLAUDE.md` e da `research/STACK.md`, que nasceu no init sem a autora ter comparado frameworks. Motivo da autora: React no portfólio (busca de vaga) e no plano de estudos. Continua: SPA sem SSR, Vite, regras em `packages/core` testadas com Vitest, mesmo frontend para web e mobile depois. — **Reversibility:** costly — depois da Fase 1, voltar para Vue reescreve toda a camada de UI (componentes, store, roteamento); hoje ainda não há código.
- **D-02:** Estado no cliente com **Redux Toolkit** (`@reduxjs/toolkit` + `react-redux`), escolhido sobre Zustand e Context+useReducer. Slices são casca fina: reducers chamam funções puras do `core` (ex.: `mergeEvents`), sem regra de negócio dentro. Cada evento do servidor vira uma action nomeada (visível no Redux DevTools). O serviço de WebSocket fica fora do React e faz `store.dispatch(...)`. Dependências novas: aprovação da autora na hora de instalar continua obrigatória. — **Reversibility:** costly — trocar a lib de estado toca todo componente que lê ou despacha.
- **D-03:** A pesquisa da fase deve rever o resto da stack do cliente que assumia Vue: roteador (pesquisa recomendava hash history; em React, ver `createHashRouter` do React Router ou equivalente), plugin do Vite para React, ESLint para React, padrão de SCSS por componente (CSS Modules em `.module.scss` ou SCSS global com tokens). Pinia 3 vs 4 deixa de existir como bloqueio.
- **D-24:** O projeto inteiro (cliente, servidor e `core`) é **TypeScript**, não JavaScript. Substitui a restrição "JavaScript (TypeScript só se o projeto adotar)" do PROJECT.md e do `.claude/CLAUDE.md`. Motivo da autora: padrão em vaga de React e checagem em tempo de compilação do contrato entre cliente, servidor e `core`. Tipos derivados dos schemas Zod (`z.infer`), sem escrever o tipo duas vezes; o Zod continua sendo a validação em tempo de execução (a fronteira de segurança). O modo estrito pode começar menos rígido e apertar depois; a pesquisa escolhe a configuração. — **Reversibility:** costly — depois da Fase 1, voltar para JS mexe em todo arquivo e no build dos três pacotes.
- **D-25:** Estilo com **Tailwind CSS** (não SCSS). Substitui a restrição "SCSS com tokens". Os tokens de design (cores, espaçamento, fontes) ficam como **variáveis CSS** ligadas ao tema do Tailwind, para o tema por campanha da Fase 5 trocar em tempo de execução. Sem CSS-in-JS. A pesquisa confirma a versão e a integração com o Vite. — **Reversibility:** costly — as classes ficam espalhadas no JSX de todos os componentes.

### Identidade e primeira abertura
- **D-04:** Há um **nome padrão por aparelho** (identidade do aparelho, ACCS-04), pedido na primeira abertura e usado em todas as mesas, com opção de trocar. O **nome da personagem é por campanha**, mas só chega com a ficha (Fase 4); o modelo de dados do assento não deve impedir isso.
- **D-05:** O fluxo da primeira abertura (pedir o nome, criar mesa, entrar com código, em que ordem e com que cara) **só se decide depois de pesquisar UI/UX de apps desse tipo**, no `/gsd-ui-phase 1`. O planner não deve inventar esse fluxo: usar o que o UI-SPEC definir.
- **D-06:** Uma pessoa (aparelho) pode estar em **várias mesas** já na Fase 1, inclusive mestre numa e jogadora noutra. Precisa de uma lista das minhas mesas.

### Feed
- **D-07:** Na Fase 1 o feed mostra o **nome do jogador** (o nome padrão); não há nome de personagem ainda.
- **D-08:** Ação e fala da personagem são **dois tipos de mensagem** (`action` e `speech`), escolhidos por um seletor junto da caixa de texto; fala e ação têm aparência diferente no feed. Narração do mestre é um terceiro tipo.
- **D-09:** O mestre **só narra** na Fase 1; fala de NPC vai dentro do texto da narração.
- **D-10:** Mensagens são **texto puro com quebras de linha**, sem Markdown e sem HTML. O texto do usuário nunca é renderizado como HTML (em React: nada de `dangerouslySetInnerHTML` com texto do usuário).
- **D-11:** Ao abrir a mesa, carrega **todo o feed** (as mesas de teste da Fase 1 são pequenas). Paginação, "carregar anteriores" e recuperação por `headSeq` são da Fase 2; não construir paginação aqui.
- **D-12:** Limite de **8.000 caracteres por mensagem**, um limite único para todos os tipos, validado no servidor (schema no `core`) e mostrado na interface com contador a partir de 80%. Base: nas 21 sessões jogadas no vault com o mestre IA, mediana de 921, p99 de 5.040 e máximo de 9.108 caracteres por texto do mestre; 8.000 corta só 0,2% e já cobre o mestre IA do v2. Mensagens da jogadora: mediana 133, p90 560.

### Lobby e presença
- **D-13:** Ao reabrir, o app abre **na última mesa aberta**, com caminho visível de volta para a lista de mesas.
- **D-14:** "Online" = **com aquela mesa aberta e conectada** (socket aberto na sala). Presença sai do WebSocket da sala, sem presença global no Directory.
- **D-15:** A lista de participantes mostra **todos os assentos** com o papel (mestre ou jogador); quem está offline aparece esmaecido. Posição e visual da lista ficam para o UI-SPEC.
- **D-16:** O feed só registra a **primeira entrada** de cada participante ("Fulano entrou na mesa"); ficar online ou offline aparece só na lista.

### Convite e endereço
- **D-17:** Código de convite com **6 caracteres em dois grupos de 3** (ex.: `K7M-3QX`), alfabeto sem caracteres ambíguos (sem 0/O, 1/I/L); ao digitar, ignora maiúscula/minúscula e hífen.
- **D-18:** Validade padrão de **7 dias**; o mestre revoga a qualquer momento e pode gerar outro.
- **D-19:** **Um código para o grupo todo** (uso múltiplo até vencer, ser revogado ou a mesa encher). Convite vencido, revogado ou com a mesa cheia explica o motivo em pt-BR.
- **D-20:** O **link https do convite abre a versão web na tela de entrar com o código já preenchido**; o código também aparece escrito, para quem usa o app digitar. Botão "Abrir no app" e deep link só na Fase 3.
- **D-21:** Servidor e versão web no **subdomínio grátis da Cloudflare** (`*.workers.dev` / `*.pages.dev`). O endereço do servidor fica num único ponto de configuração, porque entra no build instalado e na CSP. — **Reversibility:** costly — depois que amigos instalam (Fase 3), trocar o endereço exige uma versão nova pelo updater; links de convite antigos quebram (vencem em 7 dias de qualquer forma).

### Limites da mesa
- **D-22:** Até **6 jogadores + 1 mestre** por mesa, numa constante única no `core`. Mesa cheia: o código avisa em pt-BR.
- **D-23:** **Um mestre só** por mesa: quem cria a mesa ocupa o assento `role: gm` (`kind: human`).

### Decisões da autora sobre as perguntas abertas da pesquisa (2026-12-15, depois do 01-RESEARCH.md)
- **D-26:** Identidade do app: identificador neutro e permanente **`dev.bea.rpgproject`** (nomeia o cofre do token no Credential Manager e a pasta de dados do WebView2), nome visível provisório **"Mesa de RPG"** (muda depois sem perder token nem dados) e Worker **`rpgmesa`** (URL `https://rpgmesa.<conta>.workers.dev`, num ponto só de configuração, D-21). — **Reversibility:** one-way para o identificador (trocar depois órfã tokens e dados locais); costly para o nome do Worker.
- **D-27:** Repositório no GitHub **público**. Criar o repositório e o primeiro push são ações da autora (checkpoint humano), nunca do executor.
- **D-28:** Deploy do Worker na Fase 1 é **manual, da máquina da autora**: `wrangler login` uma vez (OAuth no navegador) e `npm run deploy`. Sem `CLOUDFLARE_API_TOKEN` no CI nesta fase; o CI só gera o instalador.
- **D-29:** Versões: **Vitest 5** (com `@cloudflare/vitest-plugin`, que substituiu `@cloudflare/vitest-pool-workers`; a regra "Vitest 4.1" do CLAUDE.md não vale mais) e **Hono 5**. Todo pacote é fixado na versão **cooldown** (a mais nova com pelo menos 7 dias de lançada, coluna "cooldown alternative" do Package Legitimacy Audit do 01-RESEARCH.md; quando o pacote não tem alternativa listada, a mais nova com 7+ dias no dia da instalação). TypeScript fixado em `~6.0.3`. A instalação ainda passa por um checkpoint de aprovação da autora com a lista final.

### Claude's Discretion
- Onde a identidade fica na versão web (não há cofre do sistema no navegador). Sugestão da discussão: token no `localStorage` enviado em header `Authorization`, mantendo um caminho de autenticação igual ao do app; recuperação de assento é da Fase 2. A pesquisa pode escolher outro caminho (ex.: servir o SPA pelo próprio Worker, mesma origem) se for mais simples e seguro.
- Onde o mestre vê e revoga o convite ativo (tela da mesa ou configurações da mesa), dentro do que o UI-SPEC definir.
- Se a versão web é servida pelo Cloudflare Pages ou pelos static assets do próprio Worker.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Escopo e requisitos
- `.planning/ROADMAP.md` §"Phase 1: Mesa ao vivo" — objetivo, 5 critérios de sucesso, fundações (monorepo, log de eventos sequenciado, token do aparelho, adaptador de plataforma, strings pt-BR, deploy, CI do instalador) e research flags
- `.planning/ROADMAP.md` §"Cross-cutting Rules" — teste em dois computadores + iniciante sem ajuda, mestre como assento, regras no `core`, restrições PLAT-03/05/06
- `.planning/REQUIREMENTS.md` — texto de ACCS-02/03/04/07, FEED-01/02/07, PLAT-03/06
- `.planning/PROJECT.md` — Core Value, restrições e Key Decisions (atenção: a linha de frontend Vue foi substituída por D-01/D-02)

### Pesquisa do projeto (stack de cliente desatualizada em relação a D-01/D-02)
- `.planning/research/SUMMARY.md` — decisões e riscos consolidados
- `.planning/research/ARCHITECTURE.md` — comandos por HTTP com `clientCmdId`, eventos por WebSocket filtrados por assento, `decide()`, modelo de dados (`devices`, `tables`, `memberships`, `invites`, `events`)
- `.planning/research/STACK.md` — servidor (Workers + DO, Hono, Zod, jose, partysocket, wrangler, Vitest 4.1 por causa do vitest-pool-workers), Tauri e plugins; as linhas de Vue/Pinia/Vue Router estão superadas por D-01/D-02
- `.planning/research/PITFALLS.md` — CSP/origem `http://tauri.localhost`, sucesso só em modo dev, texto do usuário como HTML
- `.planning/research/FEATURES.md` — convite, identidade leve, feed tipado

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- Nenhum: o repositório só tem `.planning/` e `.claude/CLAUDE.md`. A Fase 1 cria o monorepo (`apps/desktop`, `apps/server`, `packages/core`).

### Established Patterns
- Convenções da autora que valem aqui: regra de negócio em função pura no `core` com Vitest, store como casca fina (agora slices do Redux Toolkit), código em inglês e texto visível em pt-BR centralizado, tokens de design como variáveis CSS (agora com Tailwind, D-25), TypeScript (D-24).
- Toda dependência nova precisa de aprovação da autora antes de instalar (listar o conjunto, com justificativa curta).

### Integration Points
- Adaptador de plataforma `tauri | browser` desde a Fase 1: guarda do token (cofre do sistema no Tauri, por ACCS-04; no navegador, ver Claude's Discretion), abertura de links, e o que mais for específico do Tauri.

</code_context>

<specifics>
## Specific Ideas

- O limite de mensagem (D-12) veio de medir as narrações reais das sessões da campanha Sala Escura jogadas no vault RPG com o Claude Code.
- A autora quer que o fluxo de primeira abertura e o visual sigam uma pesquisa de UI/UX de apps desse tipo (mesas virtuais narrativas, apps de convite por código), e não uma escolha de padrão.

</specifics>

<deferred>
## Deferred Ideas

- Configuração para o app reabrir na lista de mesas em vez da última mesa (depois da v1, junto com as configurações do app).
- Nome da personagem no feed — Fase 4, com a ficha.
- Fala de NPC com nome ("falando como") — Fase 6, junto com o cadastro de NPCs.
- Formatação de mensagem (Markdown simples) — exige parser + sanitizador aprovados; fase futura.
- Comestre e transferir o assento de mestre — fase futura; mexe no `visibleTo` e no papel da IA no v2.
- Domínio próprio para servidor e web — quando fizer sentido; o endereço fica num ponto só de configuração (D-21).

</deferred>

---

*Phase: 01-mesa-ao-vivo*
*Context gathered: 2026-12-15*
