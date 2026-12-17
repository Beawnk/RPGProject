---
phase: 1
slug: mesa-ao-vivo
status: approved
reviewed_at: 2026-12-15
shadcn_initialized: false
preset: none (init na execução, com aprovação da autora — ver Design System)
created: 2026-12-15
---

# Phase 1 — UI Design Contract

> Contrato visual e de interação da Fase 1 (Mesa ao vivo). Gerado pelo gsd-ui-researcher, verificado pelo gsd-ui-checker.
> Fonte das decisões: `01-CONTEXT.md` (D-xx), respostas da autora repassadas pelo orquestrador (tema escuro, shadcn/ui, tom neutro) e pesquisa de apps comparáveis (seção "Research Sources").
> Itens marcados **aprovado pela autora em 2026-12-15** eram propostas de gosto do pesquisador; a autora confirmou todas depois de ver uma prévia visual em HTML, trocando só o acento (lilás `#9B8CFF` → verde menta claro `#B7DABB`).

**Regras gerais (valem para todas as telas):**
- Todo texto visível em pt-BR, vindo de um módulo central de strings (`strings.ts`, chaves em inglês). Nenhuma string solta em JSX (PLAT-06, Pitfall 22).
- Texto do usuário é **texto puro**: renderizado como nó de texto React com `whitespace-pre-wrap`, nunca `dangerouslySetInnerHTML`, sem Markdown, sem linkificar URL (D-10).
- Componentes só usam **tokens semânticos** (`bg-background`, `text-muted-foreground`, `bg-feed-speech`...). Proibido no JSX: classes de paleta crua (`bg-neutral-800`, `text-violet-400`), hex, `style={{...}}`. É isso que deixa o tema por campanha da Fase 5 trocar as cores em tempo de execução (D-25).
- Nenhum controle necessário escondido: toda ação principal tem rótulo de texto visível; ícone sozinho só em controles secundários com `aria-label` e Tooltip.

---

## Design System

| Property | Value |
|----------|-------|
| Tool | shadcn (decisão da autora) — ainda não inicializado; `shadcn init` roda na execução, com aprovação da autora para as dependências |
| Preset | not applicable (sem código de preset). Init proposto: base `radix`, base color `neutral`, CSS variables ligadas, ícones `lucide`; depois do init, os valores de `:root` são substituídos pelos tokens deste contrato — **aprovado pela autora em 2026-12-15** |
| Component library | Radix (via shadcn/ui) — decisão da autora |
| Icon library | `lucide-react` (padrão do shadcn) — **aprovado pela autora em 2026-12-15** |
| Font | Pilha do sistema, sem fonte baixada: `--font-sans: "Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif`; `--font-mono: "Cascadia Mono", Consolas, ui-monospace, monospace`; `--font-narration: var(--font-sans)` (token reservado para a Fase 5 trocar a fonte da narração sem mexer em componente) — **aprovado pela autora em 2026-12-15**: zero dependência e cara de app nativo no Windows; tom neutro sem serifa na narração é decisão da autora |
| Theme | Escuro, único tema da Fase 1 (decisão da autora). Tokens em `:root` com `color-scheme: dark`; tema claro e por campanha ficam para depois e só sobrescrevem variáveis |
| Radius | `--radius: 0.5rem` (8px) — **aprovado pela autora em 2026-12-15** |
| Stack | React + Redux Toolkit + TypeScript + Tailwind CSS v4 (`@theme inline` mapeando as variáveis CSS) — D-01, D-02, D-24, D-25 |

**Regra de peso de fonte depois do `shadcn add`:** os componentes gerados usam `font-medium` (500). A Segoe UI não tem 500 e cai para 400 ou 600. Ao adicionar cada componente, trocar `font-medium` por `font-semibold`, para o contrato ficar com 2 pesos (400 e 600).

---

## Spacing Scale

Valores declarados (múltiplos de 4), com a classe Tailwind correspondente:

| Token | Value | Tailwind | Usage |
|-------|-------|----------|-------|
| xs | 4px | `1` | Espaço entre ícone e rótulo, entre nome e horário |
| sm | 8px | `2` | Gap entre botões, entre avatar e nome, entre linhas da lista de participantes |
| md | 16px | `4` | Padding interno de cartões, mensagens e compositor; gap entre mensagens do feed |
| lg | 24px | `6` | Padding de diálogos e de telas de formulário; gap entre seções |
| xl | 32px | `8` | Separação entre blocos de página (título e lista de mesas) |
| 2xl | 48px | `12` | Respiro vertical do estado vazio e da tela de boas-vindas |
| 3xl | 64px | `16` | Margem superior da tela de boas-vindas em janelas >= 768px de altura |

Exceptions: nenhuma no espaçamento. No código de layout da fase, não usar passos fora da escala (`0.5`, `1.5`, `2.5`, `3`, `5`, `7`...). O interior dos componentes gerados pelo shadcn (ex.: `px-3`, `gap-1.5` do Button) fica como vem e não conta como exceção.

**Dimensões fixas de layout** (não são espaçamento; todas múltiplas de 4):

| Elemento | Medida |
|----------|--------|
| Cabeçalho da mesa e da lista | altura 56px |
| Coluna do feed | largura máxima 720px, centralizada (cerca de 80 caracteres por linha a 16px) |
| Lista de participantes (>= 1024px) | barra lateral direita fixa de 280px |
| Cartão das telas de formulário (boas-vindas, entrar, criar) | largura máxima 440px |
| Coluna da lista de mesas | largura máxima 640px |
| Alvo de toque mínimo | 44px de altura para botões, campos e linhas clicáveis (o compositor começa com 44px) |
| Avatar | 32px no feed e na lista de participantes |
| Indicador de presença | ponto de 8px |
| Textarea do compositor | cresce de 1 até 12 linhas (24px por linha), depois rola por dentro |

---

## Typography

Exatamente 4 tamanhos e 2 pesos, todos na escala padrão do Tailwind:

| Role | Size | Weight | Line Height | Tailwind | Uso |
|------|------|--------|-------------|----------|-----|
| Body | 16px | 400 | 1.5 (24px) | `text-base` | Texto das mensagens do feed (narração, ação, fala), campos, textarea, nomes na lista de mesas |
| Label | 14px | 400 / 600 | 1.43 (20px) | `text-sm` | Rótulos de campo, botões (600), nome do autor (600), horário, contador, texto auxiliar, linhas do sistema, lista de participantes, badges |
| Heading | 20px | 600 | 1.4 (28px) | `text-xl` | Nome da mesa no cabeçalho, títulos de diálogo, título do estado vazio |
| Display | 24px | 600 | 1.33 (32px) | `text-2xl` | Título das telas (boas-vindas, "Minhas mesas", "Entrar numa mesa"), código do convite em destaque (`font-mono`, `tracking-widest`) |

Pesos: 400 (regular) e 600 (semibold). Nada de 500 nem 700.
Itálico: só no texto de mensagens do tipo `action` (ver Anatomia do feed).

---

## Color

Paleta escura, neutra, com um acento só. Valores em hex nas variáveis CSS (o shadcn aceita qualquer formato de cor).

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | `#121212` (`--background`) | Fundo do app, área do feed, fundo das telas de formulário |
| Secondary (30%) | `#1C1C1C` (`--card`, `--popover`, `--sidebar`) e `#262626` (`--secondary`, `--muted`, `--accent` do shadcn) | Cabeçalho, barra de participantes, compositor, cartões, diálogos; `#262626` em hover, balão de fala, skeleton, badges |
| Accent (10%) | `#B7DABB` verde menta claro (`--primary`, `--ring`), texto sobre ele `#121212` (`--primary-foreground`) | Somente os elementos listados abaixo |
| Destructive | `#F2555A` (`--destructive`) para texto, ícone e borda de erro; `#B4232A` (`--destructive-strong`) como fundo do botão destrutivo, com texto `#FFFFFF` | Somente erros e a ação "Revogar convite" |

Acento: verde menta claro `#B7DABB`, decisão da autora em 2026-12-15, depois de comparar 14 candidatas na prévia (as cores de vinho, clareadas até passar no contraste, viravam o mesmo vermelho do botão destrutivo; o verde sálvia `#5C7057` passava só no limite). O uso restrito segue o contrato. Contraste com folga em todas as superfícies: 12,3:1 sobre `--background`, 11,2:1 sobre `--card` e 9,9:1 sobre `#262626`. **Cuidado de família de cor:** o menta agora só tem como parente o verde de online; a ação saiu da família do verde em 2026-12-17 justamente para não ser confundida com o acento. O acento continua só nos 4 usos listados e nunca pinta rótulo, ícone ou filete de mensagem. As três cores de tipo de mensagem têm a mesma claridade e o mesmo croma e mudam só no matiz (dourado, lilás, azul), e continuam diferentes sem cor pelo ícone e pelo rótulo escrito.
**Accent reserved for:**
1. Botão primário de cada tela ou diálogo (lista completa; nenhum outro botão usa estilo primário): "Entrar na mesa", "Criar mesa" (no formulário), "Enviar", "Gerar convite", "Salvar nome", "Gerar código novo" (só o botão de confirmação do AlertDialog; o botão do rodapé do D1 é `outline`), "Tentar de novo" (só no estado "Erro ao abrir a mesa", onde é a única saída principal), e o cartão de escolha "Entrar com código" na tela de boas-vindas.
2. Anel de foco (`--ring`) de todo elemento focável.
3. Estado selecionado do seletor Ação/Fala no compositor.
4. Botão flutuante "Novas mensagens" no feed.

Não usar o acento em: links de texto, ícones decorativos, badges de papel, nomes, bordas de cartão, hover de lista.

**Atenção ao mapeamento do shadcn:** o token `--accent` do shadcn é o fundo neutro de hover (`#262626`), não o acento deste contrato. O acento de 10% vive em `--primary` e `--ring`.

**Tokens completos (`:root`, tema escuro):**

| Token | Valor | Observação |
|-------|-------|------------|
| `--background` | `#121212` | |
| `--foreground` | `#E8E8E8` | contraste ~15:1 sobre o fundo; evita o branco puro em leitura longa |
| `--card` / `--card-foreground` | `#1C1C1C` / `#E8E8E8` | |
| `--popover` / `--popover-foreground` | `#1C1C1C` / `#E8E8E8` | |
| `--primary` / `--primary-foreground` | `#B7DABB` / `#121212` | texto escuro sobre o acento 12,3:1; acento sobre o fundo 12,3:1, sobre `--card` 11,2:1 e sobre `#262626` 9,9:1 |
| `--secondary` / `--secondary-foreground` | `#262626` / `#E8E8E8` | |
| `--muted` / `--muted-foreground` | `#262626` / `#A3A3A3` | `#A3A3A3` tem ~7.9:1 sobre `#121212` e ~7:1 sobre `#1C1C1C` |
| `--accent` / `--accent-foreground` | `#262626` / `#E8E8E8` | hover neutro (nome do shadcn) |
| `--destructive` | `#F2555A` | ~5.5:1 sobre `#121212` |
| `--destructive-strong` | `#B4232A` | token novo; fundo do botão destrutivo, branco por cima ~6.5:1 |
| `--border` | `#2E2E2E` | |
| `--input` | `#3A3A3A` | borda de campo |
| `--ring` | `#B7DABB` | 12,3:1 sobre o fundo |
| `--sidebar` / `--sidebar-foreground` / `--sidebar-border` | `#1C1C1C` / `#E8E8E8` / `#2E2E2E` | barra de participantes |
| `--warning` / `--warning-foreground` / `--warning-surface` | `#F5A524` / `#F5C46B` / `#2A2112` | token novo; faixa "reconectando" |
| `--presence-online` | `#4CC38A` | token novo; ponto de presença |
| `--feed-narration` | `#D9B26F` | token novo; ícone e rótulo da narração (~9:1) |
| `--feed-action` | `#E29ED6` | lilás rosado, pedido da autora em 2026-12-17 (antes verde-água, parecido demais com o acento); ícone, rótulo e filete da ação (9,0:1 sobre `--background`, 8,2:1 sobre `--card`, 7,3:1 sobre `#262626`) |
| `--feed-speech` | `#8FB3F0` | token novo; ícone e rótulo da fala (~8.8:1) |

As cores de tipo de mensagem (`--feed-*`) são **semânticas, não acento**: só pintam ícone de 16px, rótulo de 14px e o filete de 2px da ação. Nunca fundo de bloco nem texto da mensagem. Valores: **aprovado pela autora em 2026-12-15**. Tudo isso fica em variáveis para a Fase 5 sobrescrever num container `[data-campaign-theme]`.

---

## Screens & Flows

### Pesquisa que fundamenta o fluxo (D-05)

| Produto | Como entra | O que levamos |
|---------|-----------|---------------|
| Jackbox (jackbox.tv) | Uma tela com dois campos, código da sala e nome, e um botão; aceita o código na URL (`jackbox.tv/ABCD`) | Entrar = código + nome **na mesma tela**, um botão só; link com o código preenchido |
| Kahoot (kahoot.it) | PIN primeiro, depois apelido; sem conta | Sem cadastro; o nome é pedido no momento de entrar, não antes |
| Gartic Phone | Nome e avatar na tela inicial; o anfitrião copia o link de convite; convite novo cancela o antigo | Convite como link para colar no chat; "gerar novo" invalida o anterior |
| Discord | Botão "+" com duas escolhas: criar o próprio servidor ou entrar com convite; convites expiram por padrão; lista de membros à direita, agrupada por cargo e separando online/offline | Tela inicial com duas escolhas (entrar / criar); lista de participantes à direita, agrupada por papel |
| Owlbear Rodeo 2.0 | Nome de exibição e pedido de entrada, sem senha de sala | Nome de exibição como identidade leve |
| Foundry VTT | Tela de login com lista de usuários e senha | Contraexemplo: escolher usuário e senha confunde iniciante |
| Roll20 | Exige conta antes do link de convite; links mudam e quebram (é a primeira causa de problema na ajuda deles) | Contraexemplo: nada de conta; o erro de convite precisa dizer o motivo e o próximo passo |
| Registro preguiçoso (ui-patterns, Auth0) | Pedir cadastro só quando a ação precisa dele | O nome do aparelho é pedido dentro do primeiro formulário que precisa dele, não numa tela isolada antes |
| Campos de código (Chrome, Twilio, Frontend Masters) | Um campo único é mais confiável para colar e para leitor de tela do que caixas separadas | Código em **um campo só**, com aparência espaçada por CSS |

### Mapa de telas e rotas

Roteamento por hash (SPA, sem SSR). Os nomes de rota abaixo são sugestão para o planner; o que é contrato é o comportamento.

| Tela | Rota sugerida | Quem vê |
|------|---------------|---------|
| S1 Boas-vindas | `#/` sem mesas | Aparelho sem nenhuma mesa |
| S2 Entrar numa mesa | `#/entrar` e `#/entrar/:code` | Todos |
| S3 Criar mesa | `#/criar` (tela cheia na primeira vez) ou diálogo a partir de S4 | Todos |
| S4 Minhas mesas | `#/mesas` | Aparelho com >= 1 mesa |
| S5 Mesa (feed + compositor + participantes) | `#/mesa/:tableId` | Membros da mesa |
| D1 Convidar (diálogo) | sobre S5 | Só o mestre |
| D2 Seu nome (diálogo) | sobre S4 | Todos |

### Fluxo da primeira abertura (D-04, D-05) — aprovado pela autora em 2026-12-15

```
Abre o app / a versão web
├─ Veio por link de convite (web, D-20)? ── sim ─▶ S2 com o código preenchido
├─ Aparelho tem mesas e uma última mesa aberta? ─▶ S5 dessa mesa (D-13)
├─ Aparelho tem mesas, sem última mesa válida? ──▶ S4
└─ Aparelho sem mesas ───────────────────────────▶ S1 Boas-vindas
                                                    ├─ "Entrar com código" ─▶ S2
                                                    └─ "Criar uma mesa" ─────▶ S3
```

- O nome do aparelho (D-04) é pedido **dentro** de S2 ou S3, no primeiro formulário que precisa dele, com o texto "É assim que o grupo vai ver você. Dá para mudar depois." Não existe tela isolada "Qual é o seu nome?". Isso cumpre "pedido na primeira abertura" sem um passo a mais (registro preguiçoso, padrão Jackbox/Kahoot).
- Quando o aparelho já tem nome, o campo some e aparece a linha "Você vai entrar como **Ana**." com o botão de texto "Trocar nome", que reabre o campo ali mesmo.
- Na versão web, a identidade e a última mesa ficam guardadas no navegador; no app, no cofre do sistema (adaptador de plataforma). O comportamento da tela é o mesmo nas duas.

### S1 Boas-vindas

Layout: cartão centralizado (440px), margem superior `3xl` (64px) em janelas altas, `2xl` (48px) nas baixas.
- Nome do app (Label 600, `text-muted-foreground`) — string `app.name`, valor provisório "Mesa de RPG" — **aprovado pela autora em 2026-12-15**.
- Título (Display): "Vamos jogar?"
- Texto (Body, `text-muted-foreground`): "Entre na mesa de um amigo com o código do convite ou crie a sua para mestrar."
- Duas opções empilhadas, cada uma um botão grande (altura mínima 72px, ícone + título Label 600 + descrição Label 400), gap `md`:
  1. **"Entrar com código"** (ícone `KeyRound`), descrição "Recebeu um código ou link de convite? Comece por aqui." — estilo primário (acento). Vem primeiro porque a maioria do grupo é jogador.
  2. **"Criar uma mesa"** (ícone `Plus`), descrição "Você vai mestrar e convidar o grupo." — estilo `outline`.
- Foco inicial no primeiro botão.

### S2 Entrar numa mesa

Layout: cartão centralizado (440px). Botão de texto "Voltar" com `ArrowLeft` no topo (volta para S1 ou S4, o que veio antes; escondido quando a pessoa chegou direto pelo link e não tem mesas).
- Título (Display): "Entrar numa mesa"
- **Campo "Código do convite"** (um `Input` só):
  - `font-mono`, Display 24px, `tracking-widest`, centralizado, `autocomplete="off"`, `autocapitalize="characters"`, `spellcheck=false`, `inputmode="text"`, placeholder "K7M-3QX".
  - Ao digitar: converte para maiúscula, remove espaço e hífen, e mostra o hífen depois do 3º caractere (D-17). O valor enviado é o normalizado (6 caracteres).
  - Colar o link inteiro do convite extrai o código — **aprovado pela autora em 2026-12-15**.
  - Caractere fora do alfabeto (0, O, 1, I, L ou símbolo): o campo mantém o texto e mostra o erro de formato abaixo (ver Copywriting).
- **Prévia do convite** — **aprovado pela autora em 2026-12-15**, exige um endpoint público de prévia, com limite de taxa no servidor: assim que o código tem 6 caracteres válidos (ou ao abrir pelo link), o app consulta o convite e mostra um cartão (`bg-secondary`, padding `md`): ícone `Users`, "**Bea** convidou você para a mesa **A Sala Escura**." Se o convite estiver vencido, revogado, com a mesa cheia ou não existir, o cartão vira a mensagem de erro correspondente (ícone `CircleAlert`, cor `--destructive`) **antes** de a pessoa digitar o nome. Enquanto consulta: Skeleton de 1 linha no lugar do cartão.
- **Campo "Seu nome"** (só se o aparelho ainda não tem nome): `Input`, máx. 32 caracteres (`maxLength`), texto auxiliar "É assim que o grupo vai ver você. Dá para mudar depois." Com nome já definido: linha "Você vai entrar como **{nome}**." + botão de texto "Trocar nome".
- **Botão primário "Entrar na mesa"** (largura total, 44px). Sempre habilitado; a validação roda no envio e põe o foco no primeiro campo com erro. Durante o envio: spinner `Loader2` + "Entrando…", botão desabilitado.
- Sucesso: navega para S5; o feed mostra a linha de sistema "{nome} entrou na mesa." (D-16).
- Código de uma mesa em que o aparelho já está: abre S5 direto, sem erro.
- Foco inicial: pelo link com código, vai para "Seu nome" (ou para o botão, se já houver nome); sem código, vai para o campo de código.

### S3 Criar mesa

Primeira vez (aparelho sem mesas): tela cheia com o mesmo cartão de S2 e "Voltar". A partir de S4: `Dialog` com o mesmo formulário.
- Título: "Criar uma mesa" (Display na tela cheia, Heading no diálogo).
- Campo "Nome da mesa": máx. 60 caracteres, placeholder "Ex.: A Sala Escura".
- Campo "Seu nome" (mesmas regras de S2, só se faltar).
- Texto auxiliar abaixo do formulário (Label, `text-muted-foreground`): "Você será quem mestra esta mesa. Depois é só convidar o grupo."
- Botão primário "Criar mesa"; no envio: "Criando…".
- Sucesso: navega para S5 da mesa nova; o feed mostra "{nome} criou a mesa." e o estado vazio do mestre (com o atalho para convidar).
- Sem escolha de modelo de ficha nesta fase (Fase 4).

### S4 Minhas mesas (D-06)

Layout: coluna centralizada de 640px.
- Cabeçalho (56px, `bg-card`, borda inferior): nome do app à esquerda; à direita, botão `ghost` "Você: **{nome}**" com ícone `Pencil` (abre D2).
- Título (Display): "Minhas mesas", margem superior `xl`.
- Linha de ações (gap `sm`): botões `outline` "Entrar com código" (`KeyRound`) e "Criar mesa" (`Plus`). Nenhum dos dois usa acento: aqui a ação principal é abrir uma mesa.
- Lista (gap `sm`): cada mesa é um `Card` clicável inteiro (é um link, altura mínima 64px, padding `md`, hover `bg-accent`):
  - Nome da mesa (Body 600), até 2 linhas, depois reticências.
  - Badge `secondary` com o papel: "Mestre" ou "Jogador".
  - `ChevronRight` à direita (`text-muted-foreground`).
- Ordem: última aberta primeiro, depois a mais recente a entrar — **aprovado pela autora em 2026-12-15**.
- Sem nenhuma mesa, esta rota mostra S1.

### D2 Seu nome

`Dialog` com título "Seu nome", campo (máx. 32, preenchido com o atual), texto "Seu nome muda em todas as mesas, inclusive nas mensagens que você já mandou." e botões "Manter nome atual" (`outline`) e "Salvar nome" (primário). No feed, o autor aparece sempre com o nome atual do assento — **aprovado pela autora em 2026-12-15** (é uma escolha de dado: o evento guarda o assento, não o nome).

### S5 Mesa

**Hierarquia:** foco visual no feed (a história é o que a pessoa lê); ação principal no compositor (o único botão com acento fixo na tela é "Enviar"). Cabeçalho e participantes ficam em segundo plano, em `bg-card`/`bg-sidebar`.

**Layout >= 1024px:**
```
┌────────────────────────────────────────────────────────────────────┐
│ [← Minhas mesas]   A Sala Escura                   [Convidar]*     │ 56px, bg-card
├────────────────────────────────────────────────────────────────────┤
│ (faixa de conexão, só quando há problema)                          │
├──────────────────────────────────────────────┬─────────────────────┤
│        feed (máx. 720px, centralizado)        │ Participantes 280px │
│                                               │ bg-sidebar          │
│                                               │                     │
├──────────────────────────────────────────────┤                     │
│        compositor (máx. 720px)                │                     │
└──────────────────────────────────────────────┴─────────────────────┘
* só o mestre vê
```

**Layout < 1024px** (janela estreita do app ou celular na versão web): a barra lateral some; no cabeçalho aparece o botão `outline` "Participantes" com ícone `Users` e o número online ("2 online"), que abre um `Sheet` pela direita com a mesma lista. O nome da mesa encurta com reticências. Abaixo de 640px, os botões do cabeçalho mostram só o ícone, com `aria-label` e Tooltip ("Minhas mesas", "Participantes", "Convidar").

**Cabeçalho:**
- Botão `ghost` "Minhas mesas" com `ArrowLeft`, sempre visível (o caminho de volta do D-13).
- Nome da mesa (Heading), uma linha com reticências; nome completo no atributo `title`.
- Só para o mestre: botão `outline` "Convidar" com `UserPlus` (abre D1).

**Feed:** coluna com rolagem própria, `role="log"`, `aria-live="polite"`, `aria-label="Mensagens da mesa"`. Ver "Anatomia do feed".

**Compositor:** fixo no rodapé da coluna do feed, `bg-card`, borda superior, padding `md`. Ver "Compositor".

**Participantes (D-14, D-15)** — **aprovado pela autora em 2026-12-15**: barra lateral direita, padrão Discord.
- Topo: título "Participantes" (Label 600) e, abaixo, "{n} de {total} online" (Label, `text-muted-foreground`).
- Seção "Mestre" (rótulo de seção Label 600, `text-muted-foreground`), com o assento do mestre.
- Seção "Jogadores ({n})" com os assentos de jogador: online primeiro, depois por nome em ordem alfabética.
- Linha (44px, gap `sm`): avatar de 32px (círculo `bg-secondary` com as iniciais, até 2 letras, Label 600) com o ponto de presença de 8px no canto inferior direito; nome (Label 400, uma linha com reticências); quando é o próprio aparelho, o sufixo " (você)" em `text-muted-foreground`.
- Online: ponto cheio `--presence-online`, nome em `--foreground`.
- Offline (esmaecido, D-15): ponto vazado (borda de 2px `--muted-foreground`), avatar com `opacity-50`, nome em `--muted-foreground`. Não aplicar opacidade no texto: o nome tem que manter contraste >= 4.5:1.
- Cada linha tem texto para leitor de tela: "{nome}, mestre, online" / "{nome}, jogador, offline".
- Mesa só com o mestre: abaixo da seção Mestre, o texto (Label, `text-muted-foreground`) "Nenhum jogador ainda." e, para o mestre, "Use Convidar para chamar o grupo."
- Entrar e sair do online muda só a lista, nunca o feed (D-16).

### D1 Convidar (D-17, D-18, D-19, D-22) — aprovado pela autora em 2026-12-15: diálogo aberto pelo cabeçalho e pelo estado vazio

`Dialog`, título "Convidar para a mesa", largura máx. 480px, padding `lg`.

**Sem convite ativo** (nunca gerado, revogado ou vencido):
- Texto: "Gere um código para o grupo todo. Ele vale por 7 dias e você pode cancelar quando quiser."
- Se o último venceu: "O último convite venceu em {data}." acima do texto.
- Botão primário "Gerar convite" (no envio: "Gerando…").

**Com convite ativo:**
- Rótulo "Código" e o código em Display mono (`K7M-3QX`, `tracking-widest`), num bloco `bg-secondary` com padding `md`; ao lado, botão `outline` "Copiar código" (`Copy`).
- Rótulo "Link" e `Input` só de leitura com o link https; ao lado, botão `outline` "Copiar link". O link abre a versão web em S2 com o código preenchido (D-20).
- Botão `secondary` de largura total "Copiar mensagem de convite", que copia um texto pronto para colar no Discord ou WhatsApp — **aprovado pela autora em 2026-12-15**:
  `Entra na minha mesa de RPG "{mesa}"! Abre este link: {link} — ou, no app, usa o código {código}. Vale até {data}.`
- Validade (Label, `text-muted-foreground`, ícone `Clock`): "Vale até {data} às {hora}." (ex.: "Vale até 22 de dezembro às 14:30.")
- Vagas (Label, `text-muted-foreground`, ícone `Users`): "{n} de 6 vagas de jogador ocupadas." Com a mesa cheia: "A mesa está cheia (6 de 6 jogadores). O convite não aceita mais ninguém."
- Rodapé (separado por `Separator`): botão `outline` "Gerar código novo" (`RefreshCw`) e botão de texto destrutivo "Revogar convite" (`Ban`, `text-destructive`). Os dois pedem confirmação (ver Copywriting).
- Feedback de cópia: o botão troca para `Check` + "Copiado!" por 2 segundos e anuncia por `aria-live`. Sem toast.
- Um convite ativo por mesa (D-19). "Gerar código novo" revoga o atual e cria outro numa ação só.

---

## Anatomia do feed

Ordem cronológica, a mais nova embaixo. Carrega o feed inteiro ao abrir (D-11): sem paginação nem "carregar anteriores" nesta fase. Gap de `md` (16px) entre mensagens. Sem agrupar mensagens seguidas do mesmo autor (cada uma tem cabeçalho próprio).

| Tipo | Contêiner | Cabeçalho | Texto |
|------|-----------|-----------|-------|
| `narration` (mestre, D-09) | Bloco de largura total da coluna, `bg-card`, `rounded-lg`, padding `md` (16px) na vertical e `lg` (24px) na horizontal, sem avatar | Ícone `ScrollText` 16px + "Narração" (Label 600, `--feed-narration`) · nome do mestre (Label 600, `--foreground`) · horário | Body 16/24, `--foreground`, `font-family: var(--font-narration)`, `whitespace-pre-wrap`, `break-words` |
| `action` (jogador, D-08) | Linha com avatar de 32px à esquerda; o texto fica numa coluna com filete esquerdo de 2px em `--feed-action` e padding esquerdo `sm` | Nome (Label 600) · ícone `Footprints` 16px + "ação" (Label 400, `--feed-action`) · horário | Body 16/24, **itálico**, `--foreground`, `whitespace-pre-wrap`, `break-words` |
| `speech` (jogador, D-08) | Linha com avatar de 32px; o texto fica num balão `bg-secondary`, `rounded-lg`, padding `sm` na vertical e `md` na horizontal, largura máx. 100% da coluna | Nome (Label 600) · ícone `MessageCircle` 16px + "fala" (Label 400, `--feed-speech`) · horário | Body 16/24, reto, `--foreground`, entre aspas curvas “ ” postas por CSS (`before:`/`after:`), nunca inseridas no texto salvo |
| sistema (D-16) | Linha centralizada, sem avatar | — | Label 14/20, `--muted-foreground`, ícone `LogIn` (entrou) ou `Sparkles` (criou): "{nome} entrou na mesa." / "{nome} criou a mesa." |

Tratamento visual dos três tipos: **aprovado pela autora em 2026-12-15**. A diferença vem de layout (bloco largo × linha com avatar × balão), ícone, rótulo escrito e cor do rótulo, nunca só da cor.

**Horário e divisória de dia** — aprovado pela autora em 2026-12-15:
- Horário "14:32" (Label, `--muted-foreground`) ao lado do nome; data e hora completas ("15 de dezembro de 2026, 14:32") só no Tooltip, ao passar o mouse (uma dica só, sem `title` nativo); o horário não é parada de Tab, e quem usa teclado lê a data na divisória de dia; leitores de tela leem a data completa num texto oculto (autora, 2026-12-17, revisão IN-53). Formato por `Intl.DateTimeFormat('pt-BR')`, no fuso do aparelho, a partir do horário do servidor.
- Quando o dia muda entre duas mensagens: divisória centralizada com `Separator` e o texto "Hoje", "Ontem" ou "12 de dezembro" (com o ano se não for o ano corrente), Label 600, `--muted-foreground`.

**Rolagem:**
- Ao abrir a mesa: posiciona no fim do feed.
- Mensagem nova chegando: se a pessoa está a até 80px do fim, acompanha; se subiu para ler, a posição não pula e aparece o botão flutuante (acento, `rounded-full`, centralizado acima do compositor) "Novas mensagens" com `ArrowDown`, que leva ao fim com rolagem suave (instantânea com `prefers-reduced-motion: reduce`) e some (autora, 2026-12-17).
- A própria mensagem enviada sempre leva ao fim.

**Texto longo:** mensagens de até 8.000 caracteres aparecem inteiras, sem "ver mais" nem corte. `overflow-wrap: anywhere` para palavra ou URL sem espaço não estourar a coluna. URLs ficam como texto, sem link (D-10).

---

## Compositor

**Jogador (D-08):**
- Acima da caixa: `ToggleGroup` de seleção única, `aria-label="Tipo de mensagem"`, com duas opções de texto + ícone: "Ação" (`Footprints`) e "Fala" (`MessageCircle`). A selecionada usa o acento (fundo `--primary`, texto `--primary-foreground`); a outra, `outline`.
- Ao lado do seletor, texto auxiliar visível (Label, `--muted-foreground`), que muda com a opção:
  - Ação: "Descreva o que sua personagem faz."
  - Fala: "Escreva o que sua personagem diz, sem aspas."
- Padrão "Ação"; o app lembra a última escolha por mesa enquanto o app está aberto — **aprovado pela autora em 2026-12-15**.
- Placeholder da caixa: Ação "O que sua personagem faz?" / Fala "O que sua personagem diz?"

**Mestre (D-09):** sem seletor. No lugar dele, o rótulo fixo `ScrollText` + "Narração" (Label 600, `--feed-narration`) e o texto auxiliar "Narre a cena. Fala de NPC vai dentro do texto." Placeholder: "Narre o que acontece…"

**Caixa de texto:** `Textarea`, Body 16/24, altura de 1 linha (44px com padding) que cresce até 12 linhas e depois rola. `aria-label` igual ao placeholder.

**Envio** — aprovado pela autora em 2026-12-15: Enter envia; Shift+Enter quebra a linha (padrão do Discord e do WhatsApp Web, que o grupo já usa). Vale para mestre e jogador. Dica sempre visível abaixo da caixa, à esquerda (Label, `--muted-foreground`): "Enter envia · Shift+Enter pula linha". Em composição de IME (`isComposing`), Enter não envia.

**Botão "Enviar"** (primário, ícone `Send`, à direita da caixa, 44px; rótulo visível "Enviar" e `aria-label="Enviar mensagem"`):
- Desabilitado com texto vazio ou só espaços, acima de 8.000 caracteres ou sem conexão (só depois da carência de 3 s de uma queda; ver "Estados de conexão").
- Durante o envio: "Enviando…" com `Loader2`; a caixa fica só leitura e o texto continua nela até o servidor confirmar.
- Confirmado: limpa a caixa e devolve o foco a ela.
- Falhou: o texto fica na caixa e aparece o erro de envio abaixo (ver Copywriting) com o botão de texto "Tentar de novo", que reenvia com o mesmo `clientCmdId` (o servidor não duplica).

**Contador (D-12):** limite único de 8.000 caracteres, contado pela mesma função do `core` que o schema do servidor usa (a contagem da tela e a do servidor nunca divergem).
- Abaixo de 6.400 (80%): sem contador.
- De 6.400 a 8.000: "{n} / 8.000" (Label, `--muted-foreground`, à direita, abaixo da caixa), número formatado em pt-BR ("6.512 / 8.000").
- Acima de 8.000: o contador fica em `--destructive`, com o texto "{n} / 8.000 · {excesso} acima do limite"; a caixa ganha borda `--destructive` e `aria-invalid`; "Enviar" desabilita.
- A caixa **não** corta o texto colado (sem `maxLength`): a pessoa decide o que tirar.
- Atualização para leitor de tela: o contador é `aria-live="polite"` só a partir de 95% (7.600), para não anunciar a cada tecla.

---

## Estados de conexão

| Estado | O que aparece |
|--------|---------------|
| Abrindo a mesa | Cabeçalho completo; no feed, 3 Skeletons (um bloco largo de 96px e dois de 56px com círculo de avatar); compositor desabilitado com o placeholder "Conectando…" |
| Conectado | Nada extra (sem indicador quando está tudo certo) |
| Caiu, tentando de novo | Pedido da autora em 2026-12-17: a faixa só aparece quando a queda dura 3 s ou mais. Nesses 3 s nada muda na tela e "Enviar" continua ligado (o envio é HTTP: a mensagem chega ou falha com o texto guardado e "Tentar de novo"). Depois deles: faixa abaixo do cabeçalho, `bg-warning-surface`, texto `--warning-foreground`, ícone `WifiOff` e `Loader2` girando: "Conexão perdida. Tentando reconectar…"; "Enviar" desabilitado e, no lugar da dica de teclado, "Sem conexão. Seu texto fica guardado aqui." O texto já digitado não se perde |
| Sem reconectar após 30 s | Contados do início da queda ou do último "Tentar agora". A faixa troca para "Não foi possível reconectar. Verifique sua internet." + botão `outline` pequeno "Tentar agora" (as tentativas automáticas continuam). "Tentar agora" não reinicia a carência de 3 s: a faixa continua visível |
| Reconectou | Só quando a faixa de queda chegou a aparecer: a faixa mostra "Conectado de novo." (ícone `Check`, `--presence-online`) por 3 segundos e some. Uma queda que volta antes de 3 s não mostra nada, nem a faixa nem "Conectado de novo." |
| Erro ao abrir a mesa | No lugar do feed, estado de erro centralizado (ver Copywriting) com "Tentar de novo" (primário) e "Voltar para minhas mesas" (`outline`) |
| Mesa não encontrada ou sem acesso | Estado centralizado (ver Copywriting) com "Voltar para minhas mesas". Se aconteceu ao reabrir a última mesa (D-13), vai direto para S4 e mostra o aviso no topo da lista |

A conexão tolera rede lenta (autora, 2026-12-17): só reconecta depois de 2 pings seguidos sem resposta (antes, 1) e espera até 10 s para uma conexão nova abrir (antes, 4 s).

Movimento: só fades de 150ms (diálogos, faixa de conexão, botão "Novas mensagens") e a rolagem suave do botão "Novas mensagens" até o fim (autora, 2026-12-17). Com `prefers-reduced-motion: reduce`, sem animação. Mensagens novas aparecem sem animação.

---

## Copywriting Contract

Tratamento: "você", frases curtas, sem jargão técnico. Papel escrito como "Mestre" e "Jogador" nos rótulos (D-15); nas frases, a forma neutra "quem mestra a mesa" — **aprovado pela autora em 2026-12-15**.

| Element | Copy |
|---------|------|
| Primary CTA (fase) | "Entrar na mesa" (S2). Outros primários: "Criar mesa", "Enviar" (`aria-label="Enviar mensagem"`), "Gerar convite", "Salvar nome", "Gerar código novo" (na confirmação), "Tentar de novo" (no erro ao abrir a mesa) |
| Boas-vindas | Título "Vamos jogar?" · texto "Entre na mesa de um amigo com o código do convite ou crie a sua para mestrar." · opções "Entrar com código" / "Recebeu um código ou link de convite? Comece por aqui." e "Criar uma mesa" / "Você vai mestrar e convidar o grupo." |
| Empty state heading (feed, mestre) | "A mesa está pronta" |
| Empty state body (feed, mestre) | "Convide o grupo e escreva a primeira narração quando quiser começar." + botão `outline` "Convidar jogadores" (abre D1) |
| Empty state (feed, jogador) | Título "A história ainda não começou" · texto "Quando o mestre narrar, a história aparece aqui. Você já pode escrever a apresentação da sua personagem." |
| Empty state (lista de mesas) | Não existe como lista vazia: sem mesas, a rota mostra a tela de boas-vindas |
| Empty state (participantes) | "Nenhum jogador ainda." + (só mestre) "Use Convidar para chamar o grupo." |
| Error state (convite vencido) | "Este convite venceu em {data}. Peça um código novo para quem mestra a mesa." |
| Error state (convite revogado) | "Este convite foi cancelado. Peça um código novo para quem mestra a mesa." |
| Error state (mesa cheia, D-22) | "A mesa {nome} já está cheia (6 jogadores). Fale com quem mestra a mesa." |
| Error state (código não existe) | "Não encontramos uma mesa com o código {código}. Confira se digitou certo: os códigos não usam 0, O, 1, I nem L." |
| Error state (formato do código) | "O código tem 6 letras e números, como K7M-3QX. Os códigos não usam 0, O, 1, I nem L." |
| Error state (nome vazio) | "Escreva um nome para o grupo reconhecer você." |
| Error state (nome da mesa vazio) | "Dê um nome para a mesa." |
| Error state (sem servidor, formulários) | "Sem conexão com o servidor. Verifique sua internet e tente de novo." |
| Error state (envio de mensagem) | "Não foi possível enviar. Seu texto continua aqui." + botão de texto "Tentar de novo" |
| Error state (abrir a mesa) | Título "Não foi possível abrir a mesa" · texto "Verifique sua internet e tente de novo." · botões "Tentar de novo" / "Voltar para minhas mesas" |
| Error state (mesa não encontrada) | Título "Mesa não encontrada" · texto "Esta mesa não existe mais ou você não faz parte dela." · botão "Voltar para minhas mesas" |
| Error state (lista de mesas) | "Não foi possível carregar suas mesas." + botão "Tentar de novo" |
| Error state (salvar o nome, D2) | "Não foi possível salvar o nome. Tente de novo." (dentro do D2, acima dos botões) |
| Error state (gerar ou revogar convite) | "Não foi possível atualizar o convite. Tente de novo." (dentro do D1, acima do rodapé) |
| Error state (copiar) | "Não deu para copiar automaticamente. Selecione o texto e use Ctrl+C." (o texto do campo fica selecionado) |
| Destructive confirmation | Revogar convite: título "Revogar o convite?" · texto "O código {código} e o link param de funcionar na hora. Quem já entrou continua na mesa." · botões "Manter convite" (`outline`) / "Revogar convite" (`--destructive-strong`) |
| Destructive confirmation | Gerar código novo: título "Gerar um código novo?" · texto "O código {código} para de funcionar e um novo é criado, válido por 7 dias. Quem já entrou continua na mesa." · botões "Manter código atual" (`outline`) / "Gerar código novo" (primário) |

**Demais strings da fase** (para o `strings.ts`):

| Lugar | Copy |
|-------|------|
| Nome do app | "Mesa de RPG" (provisório — aprovado pela autora em 2026-12-15) |
| S2 título / campos | "Entrar numa mesa" · "Código do convite" · placeholder "K7M-3QX" · "Seu nome" · auxiliar "É assim que o grupo vai ver você. Dá para mudar depois." |
| S2 prévia | "**{mestre}** convidou você para a mesa **{mesa}**." |
| S2 nome já definido | "Você vai entrar como **{nome}**." · botão "Trocar nome" |
| S2 / S3 carregando | "Entrando…" · "Criando…" |
| S3 | "Criar uma mesa" · "Nome da mesa" · placeholder "Ex.: A Sala Escura" · "Você será quem mestra esta mesa. Depois é só convidar o grupo." |
| S4 | "Minhas mesas" · "Você: {nome}" · "Entrar com código" · "Criar mesa" · badges "Mestre" / "Jogador" |
| S4 aviso | "A última mesa aberta não está mais disponível." |
| D2 | "Seu nome" · "Seu nome muda em todas as mesas, inclusive nas mensagens que você já mandou." · "Manter nome atual" · "Salvar nome" · "Salvando…" · "Não foi possível salvar o nome. Tente de novo." |
| S5 cabeçalho | "Minhas mesas" · "Convidar" · "Participantes" · "{n} online" |
| Participantes | "Participantes" · "{n} de {total} online" · seções "Mestre" / "Jogadores ({n})" · sufixo "(você)" · leitor de tela "{nome}, {papel}, online/offline" |
| Plural | "1 online" / "2 online" (invariável); "1 de 6 vagas de jogador ocupadas" / "3 de 6 vagas…"; "Jogadores (1)" |
| Feed | rótulos "Narração" / "ação" / "fala" · sistema "{nome} entrou na mesa." / "{nome} criou a mesa." · divisória "Hoje" / "Ontem" / "{dia} de {mês}" · botão "Novas mensagens" · `aria-label` "Mensagens da mesa" |
| Compositor | "Tipo de mensagem" · "Ação" / "Fala" · auxiliares e placeholders listados em "Compositor" · "Enter envia · Shift+Enter pula linha" · "Enviar" (`aria-label` "Enviar mensagem") · "Enviando…" · "{n} / 8.000" · "{n} / 8.000 · {excesso} acima do limite" |
| Conexão | "Conectando…" · "Conexão perdida. Tentando reconectar…" · "Sem conexão. Seu texto fica guardado aqui." · "Não foi possível reconectar. Verifique sua internet." · "Tentar agora" · "Conectado de novo." |
| D1 | "Convidar para a mesa" · "Gere um código para o grupo todo. Ele vale por 7 dias e você pode cancelar quando quiser." · "O último convite venceu em {data}." · "Gerar convite" · "Gerando…" · "Código" · "Copiar código" · "Link" · "Copiar link" · "Copiar mensagem de convite" · "Copiado!" · "Vale até {data} às {hora}." · "{n} de 6 vagas de jogador ocupadas." · "A mesa está cheia (6 de 6 jogadores). O convite não aceita mais ninguém." · "Gerar código novo" · "Revogar convite" · confirmações: "Revogar o convite?" / "Manter convite" / "Revogar convite" e "Gerar um código novo?" / "Manter código atual" / "Gerar código novo" |
| Mensagem de convite copiada | `Entra na minha mesa de RPG "{mesa}"! Abre este link: {link} — ou, no app, usa o código {código}. Vale até {data}.` |

Números em pt-BR com `Intl.NumberFormat('pt-BR')` (8.000, não 8,000). Datas com `Intl.DateTimeFormat('pt-BR')`. Nenhum texto em inglês aparece na interface, nem em mensagem de erro vinda do servidor: o cliente traduz cada código de erro (`invite_expired`, `invite_revoked`, `table_full`, `invite_not_found`...) para a copy acima.

---

## UI Considerations

Applicable state considerations resolved: 26 covered, 4 backstop, 1 unresolved

Sondagem pós-verificação (`ui-consideration-probe`, 10 superfícies, 62 combinações tela × estado): as linhas abaixo cobrem as combinações aplicáveis. Dispensadas, com motivo: S1 Boas-vindas não tem dados, carga nem erro (é ela mesma o estado vazio de S4); `zero-one-many` e `populated` não se aplicam aos formulários S2, S3 e D2 (um registro só); `overflow` de S2 e S3 se resume ao texto longo dos campos, limitado a 32 e 60 caracteres; o link longo no D1 fica num `Input` só de leitura, que rola por dentro.

| Category | Element(s) | Status | Resolution / Reason |
|----------|------------|--------|---------------------|
| empty | Lista de mesas (S4) | ✅ covered | Aparelho sem mesas mostra a tela de boas-vindas S1 com as opções "Entrar com código" e "Criar uma mesa" |
| empty | Feed do mestre (só linhas de sistema) | ✅ covered | Sem nenhuma mensagem `narration`/`action`/`speech`, o feed mostra o estado vazio do mestre com o botão "Convidar jogadores" |
| empty | Feed do jogador | ✅ covered | Sem nenhuma mensagem `narration`/`action`/`speech`, o feed mostra "A história ainda não começou" abaixo da linha "{nome} entrou na mesa." |
| empty | Lista de participantes só com o mestre | ✅ covered | Mostra "Nenhum jogador ainda." e, para o mestre, "Use Convidar para chamar o grupo." |
| empty | D1 sem convite ativo | ✅ covered | Mostra a explicação e o botão "Gerar convite"; se o último venceu, mostra a data |
| loading | Lista de mesas | ✅ covered | 3 Skeletons de 64px no lugar dos cartões |
| loading | Abertura da mesa | ✅ covered | 3 Skeletons no feed e compositor desabilitado com "Conectando…" |
| loading | Prévia do convite (S2) | ✅ covered | Skeleton de 1 linha no lugar do cartão de prévia |
| loading | Botões de envio (entrar, criar, enviar, gerar, salvar) | ✅ covered | Botão desabilitado com `Loader2` e o verbo no gerúndio ("Entrando…", "Criando…", "Enviando…", "Gerando…") |
| error | Entrar com código (S2) | ✅ covered | Vencido, revogado, mesa cheia, código inexistente, formato inválido, nome vazio e sem servidor têm copy própria e aparecem abaixo do campo ou no cartão de prévia |
| error | Criar mesa (S3) | ✅ covered | Nome vazio e sem servidor têm copy própria; o formulário mantém o que foi digitado |
| error | Envio de mensagem | ✅ covered | O texto fica na caixa, aparece "Não foi possível enviar. Seu texto continua aqui." e "Tentar de novo" reenvia com o mesmo `clientCmdId` |
| error | Abrir a mesa / mesa não encontrada | ✅ covered | Estados centralizados com "Tentar de novo" e "Voltar para minhas mesas"; ao reabrir a última mesa inválida, vai para S4 com aviso |
| error | Copiar código, link ou mensagem | ✅ covered | Se a área de transferência falhar, o texto fica selecionado e aparece a instrução de Ctrl+C. Conferir `navigator.clipboard` no build de produção do Tauri (`http://tauri.localhost`) |
| error | Gerar ou revogar convite | ✅ covered | Mensagem dentro do D1, o estado anterior do convite continua na tela |
| populated | Feed com os três tipos de mensagem | ✅ covered | Narração em bloco largo `bg-card`, ação em itálico com filete, fala em balão com aspas, cada uma com ícone e rótulo escrito do tipo |
| partial | Formulário de entrar (código sem nome ou nome sem código) | ✅ covered | O botão fica habilitado; no envio, a validação marca o campo que falta e põe o foco nele |
| overflow | Feed sem paginação (D-11) | ✅ covered | O feed inteiro carrega e rola dentro da própria coluna; mesas de teste são pequenas. Virtualização e paginação ficam para a Fase 2 |
| overflow | Nome da mesa no cabeçalho | ✅ covered | Uma linha com reticências e o nome completo no `title`; na lista de mesas, até 2 linhas |
| overflow | Lista de participantes | ✅ covered | No máximo 7 assentos (D-22): cabe sem rolagem a partir de 600px de altura; abaixo disso, a barra rola |
| zero-one-many | Participantes e vagas | ✅ covered | "1 online" / "2 online"; "Jogadores (1)"; "1 de 6 vagas…" — copy correta para 0, 1 e vários |
| zero-one-many | Lista de mesas | ✅ covered | Zero mesas vira S1; uma ou várias usam o mesmo cartão, ordenadas pela última aberta |
| long-text | Mensagem de 8.000 caracteres e palavra sem espaço | 🧪 backstop | Teste visual com uma narração de 8.000 caracteres e uma URL de 300 caracteres sem espaço: nada estoura a coluna de 720px, sem rolagem horizontal, texto inteiro visível |
| long-text | Nome de 32 caracteres no feed, na lista de participantes e no cabeçalho do D2 | 🧪 backstop | Teste visual com um nome de 32 caracteres sem espaço: uma linha com reticências na lista de participantes, quebra no cabeçalho da mensagem sem empurrar o horário para fora |
| long-text | Contador do compositor | 🧪 backstop | Teste de unidade: a contagem da tela usa a mesma função do `core` que o schema do servidor; colar 8.100 caracteres mostra "8.100 / 8.000 · 100 acima do limite" e desabilita "Enviar" |
| error | Lista de mesas (S4) | ✅ covered | Falha ao carregar mostra "Não foi possível carregar suas mesas." + "Tentar de novo" no lugar da lista (ver Copywriting) |
| loading | Participantes ao abrir a mesa | ✅ covered | Enquanto a mesa abre, a barra (ou o `Sheet`) mostra 3 Skeletons de linha de 32px; a lista aparece junto com o feed |
| error | D2 Seu nome (salvar) | ✅ covered | Nome vazio usa o erro "Escreva um nome para o grupo reconhecer você."; falha do servidor mostra "Não foi possível salvar o nome. Tente de novo." dentro do diálogo, que continua aberto com o texto digitado; "Salvar nome" segue o padrão de envio ("Salvando…") |
| long-text | Prévia do convite (S2) com nome de mesa de 60 caracteres | 🧪 backstop | Teste visual: nome de mesa de 60 caracteres e nome de mestre de 32 quebram linha dentro do cartão de 440px, sem rolagem horizontal |
| unclassified | Faixa de conexão (S5) | ✅ covered | Todos os estados (abrindo, caiu, sem reconectar após 30 s, reconectou, erro ao abrir, mesa não encontrada) estão na seção "Estados de conexão" |
| loading | Feed com centenas de mensagens | ⚠ unresolved | Sem meta de desempenho definida para o feed inteiro na Fase 1; o planner assume que mesas de teste ficam abaixo de cerca de 500 mensagens e deixa a virtualização para a Fase 2 |

**Considerações abertas (tempo real e acessibilidade):**
- Tempo real: estados de conexão definidos em "Estados de conexão"; mensagem nova com a pessoa lendo acima não muda a posição (botão "Novas mensagens").
- Acessibilidade: foco visível com anel de 2px `--ring` e deslocamento de 2px em todo elemento focável; todo campo tem `Label` associado; erros ligados ao campo por `aria-describedby` e `aria-invalid`; feed com `role="log"`; diálogos do Radix prendem o foco e fecham com Esc; ordem de tabulação: cabeçalho → feed → compositor → participantes. Contraste mínimo de 4.5:1 em todo texto (valores conferidos na tabela de tokens).

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official | `button`, `input`, `label`, `textarea`, `card`, `badge`, `avatar`, `separator`, `skeleton`, `tooltip`, `dialog`, `alert-dialog`, `sheet`, `toggle-group` | not required |

Sem registros de terceiros (decisão da autora). Sem `sonner`/toast nesta fase: todo feedback é inline (evita uma dependência a mais). As dependências que o `shadcn init` e o `shadcn add` instalam (Radix, `lucide-react`, `class-variance-authority`, `clsx`, `tailwind-merge`, `tw-animate-css` ou equivalente) entram na lista de aprovação da autora antes da instalação.

---

## Research Sources

- Jackbox, como entrar num jogo (código + nome): https://support.jackboxgames.com/hc/en-us/articles/15794759479959-How-do-I-join-a-game · código na URL: https://www.jackboxgames.com/new-twitch-features/ · design de pouco atrito: https://builtin.com/articles/jackbox-games-design-party-pack
- Kahoot, PIN e depois apelido, sem conta: https://support.kahoot.com/hc/articles/360039890713
- Gartic Phone, link de convite e convite novo cancelando o antigo: https://medium.com/gartic/unlocking-gartic-phone-how-to-fully-customize-your-gartic-phone-match-3c3d67f418de · https://gamertweak.com/how-to-play-gartic-phone
- Discord, entrar com convite ou criar o próprio servidor: https://support.discord.com/hc/en-us/articles/360034842871 · https://www.computerhope.com/issues/ch002194.htm · lista de membros por cargo e online/offline (pedidos da comunidade): https://support.discord.com/hc/en-us/community/posts/1500000598902-Ability-to-collapse-users-by-role-on-sidebar
- Owlbear Rodeo 2.0, nome de exibição e pedido de entrada no lugar de senha: https://blog.owlbear.rodeo/owlbear-rodeo-dev-log-7/
- Foundry VTT, tela de login com lista de usuários: https://foundryvtt.com/article/player-orientation/
- Roll20, conta antes do convite e links que mudam: https://help.roll20.net/hc/en-us/articles/360046018993-Game-Invite-Troubleshooting · https://help.roll20.net/hc/articles/29620515876375-Invite-Promote-and-Manage-Players
- Registro preguiçoso: https://ui-patterns.com/patterns/LazyRegistration · https://auth0.com/blog/should-you-give-users-access-before-they-register/
- Campo de código único × caixas separadas: https://developer.chrome.com/docs/modern-web-guidance/guides/forms/sms-otp-form.md.txt · https://www.twilio.com/en-us/blog/developers/best-practices/best-practices-for-otp-input-forms-in-ios · https://frontendmasters.com/blog/html-css-for-a-one-time-password-input
- shadcn/ui, tokens de tema (pares surface/foreground, `@theme inline`, cores base): https://ui.shadcn.com/docs/theming · CLI (`init`, base `radix`, ícones `lucide`, base colors): https://ui.shadcn.com/docs/cli
- Pesquisa do projeto: `.planning/research/FEATURES.md` (convite, identidade leve, feed tipado, "visual acolhedor sem esconder controles"), `.planning/research/PITFALLS.md` (Pitfalls 8, 11, 16, 22, 25)

---

## Checker Sign-Off

- [x] Dimension 1 Copywriting: PASS
- [x] Dimension 2 Visuals: PASS
- [x] Dimension 3 Color: PASS
- [x] Dimension 4 Typography: PASS
- [x] Dimension 5 Spacing: PASS
- [x] Dimension 6 Registry Safety: PASS

**Approval:** approved 2026-12-15 (gsd-ui-checker, após a revisão 1)
