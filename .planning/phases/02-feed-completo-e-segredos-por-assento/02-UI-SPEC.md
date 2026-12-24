---
phase: 2
slug: feed-completo-e-segredos-por-assento
status: approved
reviewed_at: 2026-12-17
shadcn_initialized: true
preset: none (components.json style "new-york", baseColor "neutral", cssVariables, ícones lucide; componentes copiados com `shadcn view` e `cn` do pacote `cn`)
created: 2026-12-17
---

# Phase 2 — UI Design Contract

> Contrato visual e de interação da Fase 2 (Feed completo e segredos por assento). Gerado pelo gsd-ui-researcher, verificado pelo gsd-ui-checker.
> **Base:** `01-UI-SPEC.md` (aprovado em 2026-12-15) continua valendo inteiro: tokens, escala de espaçamento, tipografia, regras gerais, anatomia do feed, compositor, estados de conexão e copy. Este contrato **estende** a base e só repete um valor quando a fase o muda (e diz o que mudou).
> Fonte das decisões: `02-CONTEXT.md` (D-xx), código atual em `apps/desktop/src` (React 19 + TypeScript + Tailwind 4 + shadcn/Radix + lucide-react, tokens em `index.css`, copy em `strings.ts`) e pesquisa de apps comparáveis (seção "Research Sources").
> **Decisões da autora (Bea, 2026-12-17):** D-06 (Conversa em abas na coluna da direita) e D-10 (versões num diálogo), como o pesquisador recomendou; D-13 (sessões) numa **lista lateral à esquerda que abre com hover, sobreposta ao resto da tela**, escolha dela no lugar da barra no topo do feed. Os reforços de acessibilidade da lista (atrasos de abrir e fechar, botão de verdade, teclado, toque) foram acrescentados pelo pesquisador e estão marcados.
> **D-16 emendado pela autora (2026-12-17, depois da verificação):** os dois caminhos existem, em lugares diferentes. "Encerrar sessão" fica no menu "⋯" do canto superior direito da mesa (que também recebe "Convidar" e, no futuro, outras opções da sessão e do app); "Abrir Sessão {n+1}" fica no rodapé da lista de sessões, inclusive com uma sessão aberta, e nesse caso avisa que a atual vai ser encerrada (abrir a próxima encerra a atual sozinho, como diz o D-16 original).
> **Revisão 3, decisões da autora depois da prévia visual (2026-12-17):** "Encerrar sessão" em vermelho; cor da ação `#C7A3E0` (troca o valor da Fase 1); linha do sussurro dizendo de quem veio e sem o sufixo do mestre; abas "História | Sussurros" só para o mestre; "Para:" com nome + contagem; aviso de sussurro mais curto; "Pedir a próxima sessão" para o jogador; D6 compacto. Desfazer "abrir a próxima" ficou para depois (ideia adiada no CONTEXT, fora deste contrato).
> Itens marcados **proposta do pesquisador — a autora ainda pode trocar** são escolhas de "Claude's Discretion" que a autora viu e não contestou. O planner os trata como contrato.

**Regras gerais da Fase 1 que continuam (lembrete, não muda nada):** todo texto visível em pt-BR vindo do `strings.ts`; texto do usuário é texto puro (nó de texto React, `whitespace-pre-wrap`, `wrap-anywhere`, sem HTML, sem Markdown, sem link); componentes só com tokens semânticos (nada de hex, paleta crua ou `style={{}}` no JSX); ação principal sempre com rótulo de texto visível, ícone sozinho só em controle secundário com `aria-label` + Tooltip.

**Regras novas desta fase:**
- **O cliente nunca decide o que alguém pode ver.** Sussurros, versões anteriores e mensagens da Conversa chegam já filtradas pelo servidor (`visibleTo`, D-25). A tela só desenha o que recebeu; não existe "esconder no cliente".
- **Na dúvida sobre o destino, a mensagem não sai.** Nenhum estado da tela troca um sussurro para "Todos" sozinho (ver "Para:" no Compositor).
- **Edição não é mensagem nova:** trocar o texto atualiza a mensagem no lugar, sem rolar o feed e sem acionar "Novas mensagens".

---

## Design System

| Property | Value |
|----------|-------|
| Tool | shadcn — inicializado na Fase 1 (`apps/desktop/components.json`: style `new-york`, baseColor `neutral`, `cssVariables: true`, `iconLibrary: lucide`, sem registro de terceiros) |
| Preset | not applicable (sem código de preset). Os valores de `:root` foram substituídos pelos tokens do 01-UI-SPEC (`apps/desktop/src/index.css`) |
| Component library | Radix, pelo pacote único `radix-ui` 1.8.4 (já instalado; inclui Tabs, Popover, Checkbox e DropdownMenu, então os componentes novos desta fase **não trazem dependência npm nova**) |
| Icon library | `lucide-react` 1.89.0 |
| Font | Pilha do sistema da Fase 1 (`--font-sans` Segoe UI Variable Text…, `--font-mono` Cascadia Mono…, `--font-narration`), sem mudança |
| Theme | Escuro, único tema; tokens em `:root` (Fase 5 sobrescreve num container) |
| Radius | `--radius: 0.5rem` (8px), sem mudança |
| Stack | React 19 + Redux Toolkit + TypeScript + Tailwind CSS 4 (`@theme inline`) — o 01-UI-SPEC já foi escrito para essa stack; nada de Vue/SCSS a traduzir |

**Como entram os componentes novos (padrão do 01-02 + quick 261216-q9y):** `npx shadcn view <nome>` e cópia para `components/ui/`, importando `cn` de `"cn"` e o primitivo de `"radix-ui"`. Ao copiar, trocar `font-medium` por `font-semibold` (regra de 2 pesos da Fase 1).

---

## Spacing Scale

Mesma escala da Fase 1, sem passo novo:

| Token | Value | Tailwind | Usage nesta fase |
|-------|-------|----------|------------------|
| xs | 4px | `1` | Ícone e rótulo; cabeçalho e corpo de mensagem da Conversa; nome e marca "editada" |
| sm | 8px | `2` | Gap entre mensagens da Conversa; padding do contorno de sussurro; gap dos botões do rodapé da lista de sessões e da edição; padding horizontal das linhas da lista de sessões |
| md | 16px | `4` | Padding da coluna da Conversa, do compositor e dos cartões; gap entre mensagens do feed da história |
| lg | 24px | `6` | Padding dos diálogos novos (abrir sessão, título, recuperação); o de versões (D6) usa `md` |
| xl | 32px | `8` | Separação entre blocos de página (sem uso novo) |
| 2xl | 48px | `12` | Respiro vertical dos estados vazios do capítulo e da Conversa |
| 3xl | 64px | `16` | Sem uso novo |

Exceptions: **uma**. O botão de ícone "Editar mensagem" mede 32px (`size-8`) com ponteiro fino (`pointer: fine`) e 44px (`size-11`) com ponteiro de toque (`pointer: coarse`), para não pesar no cabeçalho de cada mensagem própria no desktop. Todo o resto segue o alvo mínimo de 44px da Fase 1.

**Dimensões fixas de layout** (novas ou alteradas; todas múltiplas de 4):

| Elemento | Medida | Mudança |
|----------|--------|---------|
| Coluna da mesa (Conversa + Participantes), >= 1024px | 320px, à direita | **Muda**: era a barra de participantes de 280px. Os 40px a mais dão leitura de chat à Conversa |
| `Sheet` da coluna da mesa, < 1024px | 320px, `max-w-full` | Muda junto (era 280px) |
| Trilho de sessões, recolhido (borda esquerda, sempre visível, em todas as larguras) | largura 56px, altura da área abaixo do cabeçalho e da faixa de conexão até o fim da janela; botão de 44px no topo | Novo. Ocupa espaço no layout (a coluna do feed começa depois dele): a 1024px sobram ~648px para o feed |
| Lista de sessões, aberta | largura 280px (abaixo de 640px: `min(280px, 100vw - 56px)`), mesma altura do trilho, encostada à direita do trilho e **por cima** do feed e do compositor, sem empurrar nem estreitar nada | Nova |
| Linha da lista de sessões | altura mínima 56px (duas linhas de Label) | Nova |
| Abas da coluna da mesa | altura 48px | Nova |
| Abas "História \| Sussurros" (só o mestre), topo da coluna do feed | altura 48px, largura da coluna do feed (à direita do trilho), gatilhos alinhados à coluna de 720px | Nova (revisão 3). Jogadores não têm essa barra |
| Linha "estão sussurrando" (aba História do mestre) | altura mínima 32px, mesma anatomia da linha de sistema | Nova (revisão 3) |
| Popover "Para:" | largura 288px, lista com altura máx. 320px e rolagem própria | Novo |
| Menu "⋯" da mesa (M1) | gatilho de 44px no canto direito do cabeçalho; menu de 240px, itens de 44px | Novo (substitui o botão "Convidar" do cabeçalho) |
| Diálogo "Versões da mensagem" | largura máx. 560px, padding 16px, sem título visível nem rodapé, `X` de 44px no canto superior direito; área das versões com altura máx. `70vh` e rolagem própria | Novo (compactado na revisão 3) |
| Diálogos "Abrir sessão", "Título da sessão", "Código de recuperação" | largura máx. 480px (igual ao D1) | Novos |
| Textarea da Conversa | cresce de 1 até 6 linhas (20px por linha), depois rola | Nova |
| Textarea de edição | cresce de 1 até 12 linhas (24px por linha), como o compositor | Nova |
| Contador de não lidas | altura 20px, largura mínima 20px, `rounded-full`, padding horizontal 4px | Novo |
| Contorno de sussurro | borda tracejada de 1px | Novo |

**Camadas (z-index):** conteúdo do feed e da Conversa e as abas "História | Sussurros" do mestre `z-0` (a lista de sessões aberta passa por cima delas) → botão "Novas mensagens" `z-10` → trilho recolhido `z-20` → lista de sessões aberta `z-30` → tudo que o Radix põe em portal (`Sheet`, `Dialog`, `AlertDialog`, `Popover`, `DropdownMenu` — inclusive o menu "⋯" da mesa —, `Tooltip`) `z-50`, o padrão dos componentes shadcn. Um diálogo aberto a partir da lista fica sempre por cima dela (e a lista fecha, ver "Lista de sessões").

---

## Typography

Sem mudança: os mesmos 4 tamanhos e 2 pesos da Fase 1.

| Role | Size | Weight | Line Height | Tailwind | Uso novo nesta fase |
|------|------|--------|-------------|----------|---------------------|
| Body | 16px | 400 | 1.5 (24px) | `text-base` | Texto das mensagens da história (inalterado), textarea de edição, texto das versões no diálogo de versões |
| Label | 14px | 400 / 600 | 1.43 (20px) | `text-sm` | **Texto das mensagens da Conversa** (400, é o que a deixa mais discreta), nome do autor na Conversa (600), abas, linha de sussurro, marca "editada", contador de não lidas (600), linhas da lista de sessões (nome 600, datas 400), número da sessão no trilho (600) |
| Heading | 20px | 600 | 1.4 (28px) | `text-xl` | Títulos dos diálogos novos, título dos estados vazios do capítulo e da Conversa |
| Display | 24px | 600 | 1.33 (32px) | `text-2xl` | Código de recuperação em destaque (`font-mono`, `tracking-widest`), como o código do convite |

Pesos: 400 e 600. Itálico: continua só no texto de `action`.

---

## Color

Paleta da Fase 1 com **um valor alterado** (`--feed-action`, decisão da autora, abaixo) e um token novo, neutro.

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | `#121212` (`--background`) | Fundo do app e do feed do capítulo |
| Secondary (30%) | `#1C1C1C` (`--card`, `--popover`, `--sidebar`) e `#262626` (`--secondary`, `--muted`, `--accent` do shadcn) | Cabeçalho, trilho e lista de sessões (`--sidebar`), coluna da mesa (Conversa e Participantes), compositores, diálogos, popover "Para:"; `#262626` no botão "Para:" em modo sussurro, no badge de status da sessão, no fundo da linha da sessão que está sendo lida e no bloco do código de recuperação |
| Accent (10%) | `#B7DABB` (`--primary`, `--ring`), texto sobre ele `#121212` | Somente os elementos listados abaixo |
| Destructive | `#F2555A` (`--destructive`) e `#B4232A` (`--destructive-strong`) | Erros, a ação "Cancelar código" de recuperação (além do "Revogar convite" da Fase 1) e **"Encerrar sessão"** (decisão da autora, 2026-12-17, para dar destaque): o item "Encerrar Sessão {n}" do menu "⋯" com texto e ícone `--destructive`, e o botão de confirmação do AlertDialog com fundo `--destructive-strong` e texto `--destructive-strong-foreground` (como o "Revogar convite") |

**Valor alterado (decisão da autora, 2026-12-17; substitui o valor da Fase 1):**

| Token | Antes | Agora | Observação |
|-------|-------|-------|------------|
| `--feed-action` | `#E29ED6` (lilás rosado) | **`#C7A3E0`** (roxo) | A autora achou o lilás rosado demais e pediu um roxo a partir da referência `#AA87AF`, nivelado com as outras cores de tipo. `#C7A3E0` é HSL 275/50/76, luminância relativa 0,437 (fala `#8FB3F0` 0,444; narração `#D9B26F` 0,477). Contraste 8,69:1 sobre `#121212` e 7,91:1 sobre `#1C1C1C`. Pinta o mesmo que antes: ícone, rótulo "ação" e filete de 2px. **O planner precisa incluir a troca do valor em `apps/desktop/src/index.css` (`--feed-action`)**; nenhum componente muda |

**Token novo:**

| Token | Valor | Observação |
|-------|-------|------------|
| `--whisper-border` (`--color-whisper-border`) | `#6B6B6B` | Contorno tracejado de mensagem sussurrada e da caixa de texto em modo sussurro. Neutro de propósito: o sussurro é um **destino**, não um tipo (D-03), então não pode competir com o dourado, o roxo e o azul que já dizem o tipo. Contraste de elemento gráfico: 3,5:1 sobre `--background` e 3,2:1 sobre `--card` (mínimo 3:1) |

O sussurro nunca é dito só pela borda: vem sempre com o ícone `Lock` e a linha escrita de quem para quem ("Sussurro de Lucas para Marina").

**Accent reserved for** (lista completa; extende a da Fase 1):
1. Botão primário de cada tela ou diálogo. Fase 1: "Entrar na mesa", "Criar mesa", "Enviar" (história), "Gerar convite", "Salvar nome", "Gerar código novo" (confirmação), "Tentar de novo" (erro ao abrir a mesa), cartão "Entrar com código". **Fase 2:** "Abrir Sessão {n}" (estado vazio da mesa nova, aviso do compositor e botão de confirmação do diálogo "Abrir a Sessão {n}"), "Abrir Sessão {n+1}" no rodapé da lista de sessões e "Encerrar e abrir a Sessão {n+1}" no D4 com sessão aberta, "Salvar edição" (edição de mensagem), "Salvar título", "Gerar código" (recuperação) e "Recuperar meu lugar" (S2 com código de recuperação).
2. Anel de foco (`--ring`).
3. Estado selecionado do seletor Ação/Fala.
4. Botão flutuante "Novas mensagens" (no feed do capítulo e na Conversa).
5. **Novo:** contador de não lidas da Conversa (na aba "Conversa (OOC)" e no botão "Conversa (OOC)" do cabeçalho), fundo `--primary`, texto `--primary-foreground`, Label 600.

"Encerrar sessão" saiu desta lista na revisão 3: o item do menu e a confirmação agora são destrutivos (ver Destructive).

Não usar o acento em: "Encerrar sessão" (menu e confirmação), abas "História | Sussurros" do mestre e o contador da aba "Sussurros" (neutro, ver abaixo), botão "Pedir a próxima sessão", botão "Para:" (nem em modo sussurro), contorno de sussurro, aba selecionada (usa `--foreground`), badge de status da sessão, trilho de sessões e linha da sessão lida, botão "Enviar" da Conversa (é `secondary`: na tela já existe o "Enviar" da história como ação principal), marca "editada", botão de editar.

---

## Screens & Flows

### Pesquisa que fundamenta os layouts (D-06, D-10, D-13)

| Produto | Como resolve | O que levamos |
|---------|--------------|---------------|
| Discord, threads | A thread abre num painel lateral à direita, lado a lado com o canal, sem tirar o canal da tela; canal com novidade fica em negrito com marcador | Conversa **ao lado** da história, nunca no lugar dela; marcador de não lido no lugar onde a pessoa clica |
| Discord, canal off-topic | Conversa fora do assunto mora num canal próprio, sem divisão por sessão | Conversa (OOC) é um chat único da mesa, fora dos capítulos (D-08) |
| Slack, threads | Painel à direita; ao estreitar a janela, o painel cobre o canal | Abaixo de 1024px, a mesma coluna vira um `Sheet` por cima do feed |
| Roll20 / Foundry VTT, sussurros | `/w Nome` ou lista de destinatários; o sussurro aparece no chat com "(Para Fulano)" e fundo diferente; no Foundry, o mestre ver sussurros entre jogadores depende de módulo | Destinatários escolhidos numa lista, não por comando; o sussurro marcado por contorno + ícone + "Sussurro para…"; aqui o mestre vê sempre, e a tela **diz** isso (D-01) |
| GitHub, histórico de comentário | Marca "edited" no topo do comentário abre a lista de revisões; qualquer um que vê o comentário vê o histórico | Marca "editada" clicável que abre as versões, visível para todo mundo que recebeu a mensagem (D-10) |
| Discord / Slack, edição | Editar abre a caixa no lugar da mensagem; Enter salva, Esc cancela; marca "(editado)" discreta | Edição no lugar, mesmo atalho do compositor |
| Discord, lista de canais | Lista vertical à esquerda, um item por canal, o atual destacado | Uma linha por sessão, a lida destacada (D-13, escolha da autora) |
| Gmail / Google Drive, menu recolhido | Com o menu lateral recolhido, passar o mouse expande a lista por cima do conteúdo, sem empurrar a página | Trilho recolhido que abre a lista por cima do feed ao passar o mouse (D-13, escolha da autora) |
| NN/g e Baymard, conteúdo que aparece no hover | Esperar 0,3 a 0,5 s com o cursor parado antes de mostrar e só esconder depois de 0,5 s fora; clique ou toque abre na hora; sem esse atraso, o menu pisca quando o mouse só atravessa | Atrasos de 300 ms para abrir e 500 ms para fechar, e um botão que abre no clique, no toque e no teclado (reforço do pesquisador) |

### O que muda no mapa de telas

| Tela | Mudança |
|------|---------|
| S2 Entrar numa mesa | Aceita também o **código de recuperação** (D-21): prévia e botão próprios |
| S4 Minhas mesas | Aviso quando o lugar de uma mesa foi para outro aparelho |
| S5 Mesa | Trilho e lista de sessões à esquerda, feed por capítulo (com abas "História \| Sussurros" só para o mestre), coluna da mesa com abas Conversa/Participantes, "Para:" nos dois compositores, edição e versões |
| D1 Convidar | Diálogo, fluxo e copy sem mudança; só a porta de entrada muda: o botão "Convidar" do cabeçalho sai e vira o item "Convidar" do menu "⋯" (o botão "Convidar jogadores" do estado vazio continua) |
| **M1 Menu "⋯" da mesa** (novo) | No cabeçalho de S5, canto superior direito; nesta fase só o mestre o vê |
| **D3 Código de recuperação** (novo) | Sobre S5, só o mestre, aberto pela linha de um jogador em Participantes |
| **D4 Abrir a Sessão {n}** (novo) | Sobre S5, só o mestre |
| **D5 Título da sessão** (novo) | Sobre S5, só o mestre |
| **D6 Versões da mensagem** (novo) | Sobre S5, todos que receberam a mensagem |

### S5 Mesa — layout novo

**Decisão da autora, 2026-12-17 (D-06):** a Conversa mora na coluna da direita, que vira uma coluna com duas abas, **"Conversa (OOC)"** (padrão) e **"Participantes"**. Motivo: dá para ler a história e a conversa ao mesmo tempo (o que a mesa ao vivo pede), não exige janela larga e reaproveita a barra e o `Sheet` que já existem. O custo é não ver a lista de participantes e a Conversa juntas; a contagem de online fica visível no rótulo da aba.

**Decisão da autora, 2026-12-17 (D-13):** as sessões ficam numa lista lateral à esquerda, que abre ao passar o mouse e fica **por cima** do resto da tela. Ver "Trilho e lista de sessões".

**>= 1024px:**
```
┌───────────────────────────────────────────────────────────────────────────┐
│ [← Minhas mesas]   A Sala Escura                               [⋯]*       │ 56px, bg-card
├───────────────────────────────────────────────────────────────────────────┤
│ (faixa de conexão, só quando há problema)                                 │
├────┬────────────────────────────────────────────┬─────────────────────────┤
│[📖]│ [História][Sussurros 2]**                  │[Conversa ③][Participantes · 3]│ 48px
│ 3  ├────────────────────────────────────────────┼─────────────────────────┤
│ ●  │   feed do capítulo (máx. 720px)            │  Conversa da mesa       │
│    │   … 🔒 Lucas e Marina estão sussurrando · Ver** │  (lista, rola sozinha)  │
│    ├────────────────────────────────────────────┼─────────────────────────┤
│    │   compositor da história (máx. 720px)      │  compositor da Conversa │
└────┴────────────────────────────────────────────┴─────────────────────────┘
 trilho  coluna do feed (flex-1)                    coluna da mesa 320px, bg-sidebar
 56px
** só o mestre: para jogadores não há barra de abas, e o feed começa no topo da coluna

Lista aberta (hover, clique, toque ou teclado), por cima do feed e do compositor:
├────┬──────────────────────────┬─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─
│[📖]│ Sessões                  │  (feed continua embaixo,
│ 3  │ ▌Sessão 3: O porão [aberta] [✎]*│   sem mudar de lugar)
│ ●  │  aberta desde 12 de dez. │
│    │  Sessão 2          [✎]*  │
│    │  10 de dezembro          │
│    │  Sessão 1          [✎]*  │
│    ├──────────────────────────┤
│    │ [Abrir Sessão 4]*        │
└────┴──────────────────────────┘
       280px, z-30, bg-sidebar, borda direita, sombra
* só o mestre vê
```

**< 1024px:** o trilho de sessões continua igual (em qualquer largura); a coluna da mesa some. No cabeçalho ficam dois botões `outline`: **"Conversa (OOC)"** (ícone `MessagesSquare`, "Conversa" no peso do botão e "(OOC)" em Label 400 `--muted-foreground`, depois o contador de não lidas) e **"Participantes"** (ícone `Users`, com "{n} online", como na Fase 1). Os dois abrem o mesmo `Sheet` pela direita (320px), já na aba correspondente. Abaixo de 640px, só ícone + `aria-label` + Tooltip ("Conversa (OOC)"), e o contador continua visível sobre o ícone ("Conversa (OOC), 3 mensagens novas" no `aria-label`).

### M1 Menu "⋯" da mesa (D-16 emendado, decisão da autora)

**Onde:** no cabeçalho de S5 (56px), no canto superior direito, no lugar exato do antigo botão "Convidar" (`TableScreen.tsx`, `HeaderButton` com `UserPlus`, hoje só para quem tem `can(seat, "invite:manage")`). **Por que o cabeçalho e não o topo do feed** (escolha do pesquisador): o cabeçalho é o canto superior direito que já existe em toda largura de janela e já guardava a ação do mestre; o topo do feed não tem barra própria desde que as sessões foram para o trilho, e um botão solto ali brigaria com a lista de sessões aberta por cima e com a rolagem. O menu também vai guardar opções do app, que não pertencem a uma sessão.

- **Gatilho:** botão `ghost` só com ícone `MoreHorizontal`, 44px, `aria-label` "Mais opções da mesa" + Tooltip "Mais opções", `aria-haspopup="menu"`. Fica à direita de tudo no cabeçalho, inclusive dos botões "Conversa (OOC)" e "Participantes" abaixo de 1024px. Ícone sozinho é permitido aqui (controle secundário, regra da Fase 1).
- **Conteúdo** (`DropdownMenu` do shadcn, já listado, `align="end"`, largura 240px, `z-50` como os outros portais):
  1. "Convidar" (ícone `UserPlus`) → abre D1, igual à Fase 1.
  2. `DropdownMenuSeparator` e "Encerrar Sessão {n}" (ícone `BookCheck`), **só quando há sessão aberta**, em **vermelho**: texto e ícone `--destructive`, foco/hover com fundo `--accent` e o texto continua `--destructive` (decisão da autora, 2026-12-17, para dar destaque). Abre a confirmação "Encerrar a Sessão {n}?", cujo botão de confirmar é destrutivo (`--destructive-strong`). A copy continua calma: encerrar ainda tem volta por "Reabrir" (D-16). Sem sessão aberta, o item não aparece.
- Itens de 44px de altura, Label 400 com ícone de 16px; teclado e foco do Radix (setas, Enter, Esc devolve o foco ao gatilho).
- **Quem vê:** nesta fase todos os itens são do mestre, então **o gatilho não aparece para jogadores** (um menu vazio seria um controle sem uso). Quando entrarem opções que servem a todos (ex.: configurações do app), o gatilho passa a aparecer para todos, mostrando só os itens que cada um pode usar.
- **Crescimento:** entradas futuras de sessão e de app vão neste menu, agrupadas por `DropdownMenuSeparator` (mesa, sessão, app).
- Com o antigo botão removido, nada o substitui na barra: o espaço fica com o "⋯". A dica de Participantes muda para apontar a nova porta (ver Copywriting).

**Ordem de tabulação:** cabeçalho (incluindo o "⋯") → botão do trilho de sessões (e a lista, quando aberta) → abas "História | Sussurros" (só o mestre) → feed → compositor da história → abas → Conversa → compositor da Conversa.

### Coluna da mesa: abas

- `Tabs` (shadcn) com `TabsList` de 48px, `border-b`, dois gatilhos de largura igual, Label 600.
- Aba selecionada: texto `--foreground` e filete inferior de 2px `--foreground`. Não selecionada: `--muted-foreground`, hover `--foreground`. (Sem acento.)
- Rótulos: **"Conversa (OOC)"** + contador de não lidas (quando > 0); "Participantes · {n}" com o número de online.
  - "Conversa" no estilo do rótulo da aba (Label 600, cor da aba). "(OOC)" logo depois, com um espaço, em Label **400** `--muted-foreground` (mesmo quando a aba está selecionada), como dica para quem já jogava pelo chat da IA (decisão da autora, 2026-12-17). O contador vem depois do "(OOC)".
  - Nome acessível da aba: "Conversa (OOC)" e, com novidade, "Conversa (OOC), {n} mensagens novas".
- Aba padrão ao abrir a mesa: "Conversa (OOC)". O app lembra a última aba por mesa enquanto está aberto (como o tipo Ação/Fala).
- O conteúdo de "Participantes" é a lista da Fase 1 sem mudança, mais o botão de opções do mestre em cada jogador (ver D3).

### Conversa (OOC, D-05, D-07, D-08)

Chat único da mesa, fora dos capítulos, aceito com ou sem sessão aberta. Visual mais discreto que a história.

- Lista com rolagem própria, `role="log"`, `aria-live="polite"`, `aria-label="Conversa da mesa"`, padding `md`, gap `sm` entre mensagens.
- **Mensagem da Conversa:** sem avatar, sem rótulo de tipo, sem balão.
  - Cabeçalho (Label, gap `xs`): nome (600, `--foreground`, `wrap-anywhere`) · horário (400, `--muted-foreground`, mesmo `MessageTime` da Fase 1) · marca "editada" se houver · botão de editar se for minha.
  - Corpo: Label 14/20, peso 400, `--foreground`, `whitespace-pre-wrap`, `wrap-anywhere`.
- **Linhas do sistema da mesa vivem aqui** (proposta do pesquisador — a autora ainda pode trocar; item de "Claude's Discretion"): "{nome} criou a mesa.", "{nome} entrou na mesa.", "{nome} voltou à mesa em outro aparelho." (recuperação). Mesmo visual da linha de sistema da Fase 1 (centralizada, Label, `--muted-foreground`, ícones `Sparkles`, `LogIn`, `MonitorSmartphone`). Motivo: entrar na mesa é um fato da mesa, não da história, e assim funciona sem sessão aberta.
- Divisória de dia igual à do feed ("Hoje", "Ontem", "12 de dezembro").
- Sem divisória de sessão (D-08).
- Rolagem: mesmas regras do feed (abre no fim; segue se estiver a até 80px do fim; senão aparece "Novas mensagens", em acento, centralizado acima do compositor da Conversa).
- Paginação: abre com as 50 mensagens mais recentes e busca as 50 anteriores ao chegar a 200px do topo (ver "Paginação").

**Compositor da Conversa** (no rodapé da coluna, `bg-sidebar`, borda superior, padding `md`, gap `sm`):
1. Linha "Para:" (mesmo controle da história, ver "Para:").
2. Linha da caixa: `Textarea` Label 14/20, 1 a 6 linhas, placeholder "Escreva para a mesa…", `aria-label="Mensagem na Conversa"`; à direita, botão `secondary` só com ícone `Send`, 44px, `aria-label="Enviar na Conversa"` + Tooltip "Enviar".
3. Abaixo: o contador de 8.000 caracteres (mesmas regras da Fase 1, mesma função do `core`) e o erro de envio com "Tentar de novo". A dica "Enter envia · Shift+Enter pula linha" não aparece aqui (falta largura); o comportamento do Enter é o mesmo.
- Mesmas regras de envio da Fase 1: Enter envia, Shift+Enter pula linha, IME não envia, `clientCmdId` reaproveitado no "Tentar de novo", texto fica na caixa se falhar, "Enviar" desligado depois da carência de 3 s de uma queda.

**Não lidas (D-06, D-29):**
- Conta as mensagens da Conversa visíveis para mim, de outras pessoas, com `seq` acima do meu cursor de leitura no servidor. Linhas de sistema não contam.
- Aparece na aba "Conversa (OOC)" e no botão "Conversa (OOC)" do cabeçalho (< 1024px), depois do "(OOC)": pílula de acento, "1" a "9", depois "9+". `aria-label` da aba: "Conversa (OOC), {n} mensagens novas" ("Conversa (OOC), 1 mensagem nova").
- **Com a aba "Conversa (OOC)" ativa e a lista a até 80px do fim, a pílula não aparece** (recomendação do checker): a pessoa já está vendo as mensagens, e assim a tela nunca mostra a pílula junto com o "Novas mensagens" da Conversa. Se a janela estiver sem foco nesse momento, as mensagens só viram lidas no servidor quando ela voltar ao foco, mas a pílula continua escondida.
- **Vira lida** quando as três coisas são verdade: a lista da Conversa está na tela (aba ativa e, abaixo de 1024px, o `Sheet` aberto), a janela está visível e em foco, e a lista está a até 80px do fim. O cliente envia o cursor ao servidor sem pressa (agrupado), e a pílula some na hora na tela.
- Sem divisória "não lidas" nesta fase (Fase 7).

### Trilho e lista de sessões, feed por capítulo (D-13 a D-17)

**Decisão da autora, 2026-12-17 (D-13):** cada sessão é um chat separado (CONTEXT), e a escolha de qual ler fica numa **lista lateral à esquerda que abre ao passar o mouse e fica por cima do resto da tela**, no estilo da lista de canais do Discord. Atrasos, botão, teclado e toque abaixo são **reforços do pesquisador**: hover não existe no toque (e a stack mira o Tauri mobile depois), nem no teclado, e sem atraso a lista piscaria toda vez que o mouse cruzasse a borda.

**Trilho recolhido** (56px, `bg-sidebar`, `border-r border-sidebar-border`, `z-20`, sempre visível, em todas as larguras):
- No topo, um **botão de verdade** (`ghost`, 44px, centralizado): ícone `BookOpen` 20px e, logo abaixo dele, dentro do mesmo botão, o **número da sessão que está sendo lida** (Label 600, `--foreground`, ex.: "3") e um ponto de 8px de status: cheio em `--foreground` quando ela está aberta, vazado (borda de 2px `--muted-foreground`) quando encerrada. Sem nenhuma sessão: só o ícone.
- `aria-label` do botão: "Sessões. Você está lendo a {nome}, {aberta | encerrada}" (sem sessão: "Sessões. Nenhuma sessão ainda"); `aria-expanded` e `aria-controls` apontando para a lista. Tooltip "Sessões" só quando a lista está fechada.
- **Por que o número no trilho, e não um rótulo no topo do feed** (pedido de manter a sessão atual identificável com a lista fechada; escolha do pesquisador): é a opção mais leve, sem elemento novo no feed e sem roubar altura da história. O nome completo não se perde: o feed de cada sessão começa com "Sessão {n} começou", o `aria-label`/Tooltip dizem o nome inteiro, e quem está lendo uma sessão antiga já vê no compositor "Você está lendo a Sessão {n}, já encerrada."
- O resto do trilho, abaixo do botão, é área vazia que também conta para o hover.

**Como a lista abre e fecha:**

| Entrada | Abre | Fecha |
|---------|------|-------|
| Mouse | Cursor parado no trilho por **300 ms** (o fundo do botão muda para `--accent` em até 100 ms, como retorno imediato) | Cursor fora do trilho **e** da lista por **500 ms**; voltar antes disso cancela o fechamento |
| Clique no botão | Na hora, sem atraso | Clique de novo no botão, clique fora, Esc, ou escolher uma sessão |
| Toque | Toque no botão, na hora | Toque no botão, toque fora, ou escolher uma sessão |
| Teclado | Enter ou Espaço no botão; o foco vai para a linha da sessão que está sendo lida | Esc (foco volta para o botão), Enter/Espaço no botão, ou escolher uma sessão (foco vai para o feed) |

- Aberta pelo mouse, a lista **não puxa o foco** (o foco fica onde estava, por exemplo no compositor). Aberta por clique, toque ou teclado, ela se comporta como um popover: o foco entra, Tab percorre as linhas e o rodapé, Esc fecha.
- Aberta pelo clique, toque ou teclado, ela não fecha só porque o mouse saiu (fecha pelos meios da coluna "Fecha").
- **Clique fora só fecha a lista** (decisão da autora, 2026-12-17, no lugar da recomendação do checker): com a lista aberta (por hover, clique ou toque), um clique fora dela a fecha **na hora** (sem esperar os 500 ms) e é **consumido**: não chega ao elemento de baixo. Clicar na caixa do compositor só fecha a lista, e clicar em "Enviar" não envia. É preciso um segundo clique para agir. Motivo: a autora acha incômodo quando um clique feito para fechar algo dispara uma ação por baixo.
  - **Mecânica:** o `Popover` continua **não modal** (`modal={false}`), para a lista aberta pelo hover não roubar o foco do compositor nem prender o foco. Enquanto a lista está aberta, uma camada transparente (`fixed`, `z-[29]`, logo abaixo da lista em `z-30`, cobrindo a área à direita do trilho) recebe o `pointerdown`, fecha a lista e absorve o clique. Mover o mouse sobre essa camada conta como "fora da lista" para o atraso de 500 ms. O teclado não muda: Esc fecha, e o foco continua onde estava.
  - **Anotado para testar (pedido da autora):** conferir no teste de dois computadores (UAT) se o clique consumido incomoda na prática, por exemplo quando o mestre clica no compositor para escrever. A alternativa, em que o clique passa para o elemento de baixo, fica registrada aqui caso a autora queira trocar depois.
- Abrir um diálogo pela lista (D4, D5) fecha a lista; ao fechar o diálogo, o foco volta para o botão do trilho.
- Sem animação de deslizar: aparece e some com o fade de 150ms da Fase 1 (nada com `prefers-reduced-motion: reduce`).
- **Implementação com o que já existe** (sem dependência nova): `Popover` do Radix controlado (`open`/`onOpenChange`), com `PopoverAnchor` no trilho inteiro, `side="right"`, `align="start"`, `sideOffset={0}`, altura do conteúdo `var(--radix-popper-anchor-height)`, largura 280px; os atrasos são dois timers ligados a `onPointerEnter`/`onPointerLeave` do trilho e do conteúdo (só com `pointerType === "mouse"`); na abertura pelo mouse, `onOpenAutoFocus` com `preventDefault()`. O `HoverCard` do Radix **não** serve: ele ignora toque e não é feito para conteúdo com botões.

**Lista de sessões aberta** (280px, altura do trilho, `bg-sidebar`, `border-r border-sidebar-border`, sombra, `z-30`, encostada à direita do trilho, **por cima** do feed e do compositor; nada embaixo muda de lugar):
- `nav` com `aria-label="Sessões da mesa"`. Topo: título "Sessões" (Label 600, `--muted-foreground`), padding `md`.
- Lista com rolagem própria, da sessão mais nova (no topo) para a mais antiga. Cada linha (altura mínima 56px, padding horizontal `sm`) tem:
  - **Botão principal da linha** (largura cheia): linha 1 "Sessão 3: O porão" (Label 600, até 2 linhas, depois reticências; nome completo no `title`) + badge `secondary` "aberta" na sessão aberta; linha 2 (Label 400, `--muted-foreground`): aberta → "aberta desde 12 de dezembro"; encerrada no mesmo dia → "14 de dezembro"; encerrada em outro dia → "12 a 14 de dezembro". Datas com `Intl.DateTimeFormat('pt-BR')`, ano só quando não é o corrente.
  - **A sessão que está sendo lida:** fundo `--accent` (`#262626`), filete esquerdo de 2px `--foreground` e `aria-current="true"`. Hover nas outras: fundo `--accent`.
  - **Só o mestre:** ao lado do botão principal (irmão, não dentro dele), botão de ícone `Pencil` (`ghost`, 44px, `aria-label` "Trocar título da Sessão {n}" + Tooltip "Trocar título"), sempre visível com a lista aberta; abre D5. Vale para sessão aberta ou encerrada (proposta do pesquisador — a autora ainda pode trocar: o título é só um rótulo, trocar não muda nenhum evento).
- **Escolher uma linha:** fecha a lista e carrega a sessão (Skeleton da Fase 1 no lugar do feed enquanto carrega). Uma sessão **encerrada** abre no **começo** (na linha "Sessão {n} começou"), porque quem volta a uma sessão antiga quer reler a partir do início; a sessão **aberta** abre no **fim**, onde a conversa está acontecendo (como ao abrir a mesa).
- **Rodapé da lista, só o mestre** (`border-t`, padding `md`, gap `sm`, botões de largura cheia, 44px, fixo embaixo da lista; escolha do pesquisador: é onde a ação de criar o próximo item fica em listas como a de canais do Discord, e fica sempre no mesmo lugar, com qualquer quantidade de sessões):
  - **Sempre:** "Abrir Sessão {n+1}" (primário, ícone `BookPlus`), **mesmo com uma sessão aberta** (D-16 emendado). Abre D4; com sessão aberta, o D4 vem com o aviso de que a atual vai ser encerrada (ver D4).
  - **Nenhuma aberta e valendo a regra de D-16:** também `outline` "Reabrir Sessão {n}" (ícone `RotateCcw`, sem confirmação).
  - "Encerrar sessão" **não** fica aqui: mora no menu "⋯" da mesa (M1).
- **Mesa sem nenhuma sessão:** no lugar das linhas, "Nenhuma sessão ainda." (Label, `--muted-foreground`, padding `md`); o mestre tem "Abrir Sessão 1" (primário) no rodapé.
- **Carregando a lista** (se ela não vier junto com a abertura da mesa): 3 Skeletons de 56px no lugar das linhas; o número do trilho espera a sessão lida ser conhecida (até lá, só o ícone).
- **Erro ao carregar a lista:** "Não foi possível carregar as sessões." (Label, `--muted-foreground`) + botão de texto "Tentar de novo".
- **Ao vivo:** uma sessão nova aparece no topo da lista; abrir, encerrar ou reabrir atualiza o badge, a linha 2 e o ponto do trilho na hora.

**Qual sessão aparece:**
- Ao abrir a mesa: a sessão aberta, no fim; sem sessão aberta, a última encerrada (D-13), no fim; sem nenhuma, o estado vazio da mesa nova.
- Escolher na lista carrega a sessão escolhida (começo ou fim, como acima).
- **Ao vivo, o mestre abre uma sessão nova:** quem estava lendo a sessão que era a atual (ou a última encerrada) passa sozinho para a nova; quem estava lendo uma sessão mais antiga continua nela e vê no compositor "Ir para a Sessão {m}".
- **Ao vivo, o mestre encerra a sessão:** a linha de fim aparece no feed de quem está nela e o compositor troca para o aviso (abaixo). O texto que a pessoa estava digitando **continua guardado** (o rascunho do compositor fica por mesa, não por sessão) e volta quando a caixa reaparece.

**Início e fim no feed (critério 3):** cada sessão começa com uma linha de sistema e, quando encerrada, termina com outra (mesmo visual de linha de sistema da Fase 1):
- Início (ícone `BookOpen`): "Sessão 3 começou · 12 de dezembro, 20:00".
- Fim (ícone `BookCheck`): "Sessão 3 encerrada · 14 de dezembro, 23:10".
- Reabertura (ícone `RotateCcw`), no ponto em que aconteceu: "{mestre} reabriu a sessão · 15 de dezembro, 19:00". A linha de fim anterior continua no lugar (o log só cresce).
- A divisória de dia continua funcionando dentro da sessão, que pode durar vários dias.

**Compositor da história fora de uma sessão aberta (D-15):** no lugar da linha do tipo e da caixa, um aviso no mesmo rodapé (`bg-card`, padding `md`), ícone `Info` 16px + texto Label `--muted-foreground`, e botões quando houver:

| Situação | Quem | Aviso | Botões |
|----------|------|-------|--------|
| Mesa sem nenhuma sessão | Mestre | "A história começa quando você abrir a Sessão 1." | nenhum (o botão está no estado vazio do feed) |
| Mesa sem nenhuma sessão | Jogador | "A história começa quando o mestre abrir a Sessão 1. Enquanto isso, use a Conversa." | nenhum |
| Última sessão encerrada, nenhuma aberta | Mestre | "A Sessão {n} foi encerrada. Abra a próxima para o grupo voltar a escrever." | "Abrir Sessão {n+1}" (primário, abre D4) e "Reabrir Sessão {n}" (`outline`, ícone `RotateCcw`, sem confirmação) |
| Última sessão encerrada, nenhuma aberta | Jogador | "A Sessão {n} foi encerrada. A história continua quando o mestre abrir a próxima. Enquanto isso, use a Conversa." | "Pedir a próxima sessão" (`outline`, ícone `Hand`; decisão da autora, revisão 3, ver abaixo) |
| Lendo uma sessão antiga, outra está aberta | Todos | "Você está lendo a Sessão {n}, já encerrada." | "Ir para a Sessão {m}" (`outline`) |
| Lendo uma sessão antiga, nenhuma aberta | Todos | Igual à linha "última sessão encerrada" do papel | Mestre: os mesmos dois botões, só se a sessão lida for a última encerrada; senão nenhum. Jogador: "Pedir a próxima sessão" |

**"Pedir a próxima sessão"** (jogador, decisão da autora, revisão 3): envia uma mensagem **comum da Conversa (OOC)**, de autoria do jogador, para Todos, com o texto fixo "Estou disponível para jogar. Mestre, pode abrir a próxima sessão?". Usa o mesmo envio da Conversa (`clientCmdId`, mesma regra de falha). Não há mudança no servidor: é uma mensagem normal, que o jogador pode editar como qualquer outra.
- Enviando: "Enviando…" com `Loader2`, botão desligado.
- Enviado: o botão fica desligado com ícone `Check` e "Pedido enviado", **só neste aparelho** (estado no cliente), para aquela sessão encerrada, até alguma sessão abrir. Reabrir o app volta o botão ao normal (aceitável: no máximo um segundo pedido).
- Falhou: "Não foi possível enviar o pedido. Tente de novo." (`--destructive`) abaixo, e o botão volta a "Pedir a próxima sessão".
- O lado do mestre não muda: ele já tem "Abrir Sessão {n+1}" e "Reabrir Sessão {n}" nesse aviso.

"Reabrir" só aparece para a **última** sessão encerrada e só enquanto nenhuma outra foi aberta depois dela (D-16). **Os dois caminhos do D-16 emendado:** o mestre pode encerrar pelo menu "⋯" e depois abrir a próxima (pelo aviso do compositor ou pela lista), ou abrir a próxima direto pela lista, que encerra a atual sozinha depois do aviso no D4. O aviso do compositor (tabela acima) não muda: só aparece sem sessão aberta.

### Estados vazios do feed do capítulo

| Situação | Mestre | Jogador |
|----------|--------|---------|
| Mesa sem nenhuma sessão | Título "A mesa está pronta" · texto "Convide o grupo e abra a Sessão 1 quando quiser começar a história." · botões "Abrir Sessão 1" (primário, abre D4) e "Convidar jogadores" (`outline`, abre D1) | Título "A história ainda não começou" · texto "Quando o mestre abrir a Sessão 1, a história aparece aqui. Enquanto isso, dá para conversar com o grupo na Conversa." |
| Sessão aberta, sem mensagem ainda | Título "A Sessão {n} começou" · texto "Escreva a primeira narração quando quiser." | Título "A Sessão {n} começou" · texto "Quando o mestre narrar, a história aparece aqui. Você já pode escrever o que sua personagem faz." |
| Sessão encerrada sem mensagem | Linhas de início e fim + texto centralizado "Nenhuma mensagem nesta sessão." (Label, `--muted-foreground`) | Igual |

Visual dos estados vazios = o da Fase 1 (centralizado, respiro `2xl`, título Heading, texto Body `--muted-foreground`). Os estados vazios da Fase 1 ("Convide o grupo e escreva a primeira narração…" e "Quando o mestre narrar…") são substituídos por estes.

### D4 Abrir a Sessão {n}

`Dialog`, 480px, padding `lg`. Duas variantes; **com sessão aberta, o próprio D4 é a confirmação** (D-16 emendado). Escolha do pesquisador: um diálogo só, com o aviso e o título juntos, em vez de uma confirmação seguida de outro diálogo.

**Sem sessão aberta** (aviso do compositor, estado vazio ou rodapé da lista): abre direto, como antes.
- Título: "Abrir a Sessão {n}".
- Campo "Título da sessão (opcional)", `Input`, máx. 60 caracteres, placeholder "Ex.: O porão". Texto auxiliar: "Aparece como “Sessão {n}: O porão”. Dá para trocar depois."
- Botões: "Voltar" (`outline`) e "Abrir Sessão {n}" (primário; no envio "Abrindo…").

**Com sessão aberta** (só pelo rodapé da lista de sessões):
- Título: "Abrir Sessão {n+1}?".
- Antes do campo, aviso em bloco `bg-warning-surface`, padding `md`, `rounded-lg`, ícone `TriangleAlert` em `--warning`, texto Label `--warning-foreground`: "A Sessão {n}: {título} vai ser encerrada. Depois disso, ela não pode ser reaberta." (sem título: "A Sessão {n} vai ser encerrada. …"). A segunda frase vem do D-16: só a última encerrada pode ser reaberta, e só enquanto nenhuma outra foi aberta depois dela.
- O mesmo campo de título e o mesmo auxiliar.
- Botões: "Continuar na Sessão {n}" (`outline`) e "Encerrar e abrir a Sessão {n+1}" (primário; no envio "Abrindo…").
- Sucesso: a sessão {n} ganha a linha de fim, a {n+1} começa, e todo mundo que lia a {n} passa para a {n+1} (regra "ao vivo" acima).
- Sucesso: fecha, o feed troca para a sessão nova (linha de início) e o foco vai para a caixa do compositor.
- Erro: "Não foi possível abrir a sessão. Tente de novo." dentro do diálogo, acima dos botões; o título digitado fica.

### D5 Título da sessão

`Dialog`, 480px. Título "Título da Sessão {n}". Campo "Título" (máx. 60, preenchido com o atual), auxiliar "Deixe vazio para ficar só “Sessão {n}”." Botões "Manter título" (`outline`) e "Salvar título" (primário; "Salvando…"). Erro: "Não foi possível salvar o título. Tente de novo."

### Para: (sussurro, D-01, D-02, D-03, D-07)

Mesmo controle nos dois compositores (história e Conversa). Sussurro é destino, não tipo: na história combina com Ação/Fala (jogador) e Narração (mestre); na Conversa, com a mensagem da Conversa.

**Botão "Para:"** (na linha acima da caixa, depois do seletor de tipo na história; sozinho na Conversa):
- Para todos: botão `outline`, ícone `Users`, "Para: Todos", `ChevronDown`.
- Sussurro: botão `secondary` (`#262626`), ícone `Lock`, `ChevronDown`, com o rótulo (decisão da autora, revisão 3: nome + contagem):
  - 1 pessoa: "Para: Marina".
  - 2 pessoas: "Para: Marina e Bia".
  - 3 ou mais: "Para: Marina +2" (o primeiro nome escolhido + quantos faltam).
  - Ao lado, botão de ícone `X` (`ghost`, 44px, `aria-label` e Tooltip "Voltar para Todos").
- Tooltip e `aria-label` do botão listam **todo mundo**: "Para quem vai a mensagem: Marina, Bia e Caio" (`Intl.ListFormat`); para todos, "Para quem vai a mensagem: Todos".
- Sem nenhum outro participante ativo na mesa: botão desligado, Tooltip "Ainda não tem ninguém para receber um sussurro."

**Popover** (288px, padding `md`), título "Quem vê esta mensagem?" (Label 600):
- Primeiro item, "Todos" (ícone `Users`), com `Check` quando selecionado (`aria-pressed`).
- `Separator` e o rótulo "Só para:" (Label 600, `--muted-foreground`).
- Uma linha por participante ativo (exceto eu), 44px: `Checkbox` + nome (Label, uma linha com reticências) + badge `secondary` "Mestre" no mestre. Mestre primeiro, depois jogadores em ordem alfabética.
- Marcar alguém tira "Todos"; desmarcar todo mundo volta para "Todos"; clicar em "Todos" desmarca todo mundo. Muda na hora, sem botão de confirmar; fecha com Esc ou clique fora.
- Para um jogador, abaixo da lista, sempre (Label, `--muted-foreground`, ícone `Eye`): "O mestre vê todos os sussurros da mesa."

**O destino fica guardado** por mesa e por compositor enquanto o app está aberto (como o tipo Ação/Fala): o mestre que manda três sussurros seguidos não precisa escolher de novo. Motivo: esquecer de **voltar** para Todos só deixa uma mensagem privada demais; esquecer de **escolher** de novo vazaria um segredo para a mesa inteira.

**Compositor em modo sussurro:**
- A caixa de texto ganha a borda tracejada `--whisper-border` (no lugar de `--input`).
- Linha acima da caixa (Label, `--muted-foreground`, ícone `Lock`; versão curta, decisão da autora, revisão 3; os nomes já estão no botão "Para:"):
  - Jogador para outros jogadores (com ou sem o mestre marcado): "Sussurro: só os selecionados e o mestre veem." (D-01: o mestre sempre lê)
  - Jogador só para o mestre: "Sussurro: só o mestre vê."
  - Mestre: "Sussurro: só os selecionados veem."
  - Grafia "veem", sem acento (Acordo Ortográfico de 2009).
- "Enviar" continua com o mesmo rótulo; o `aria-label` vira "Enviar sussurro".

**Destinatário que saiu** (assento inativo por recuperação, D-23): sai da seleção. Se a seleção ficar vazia, o botão vira "Para: escolha alguém" com borda `--destructive`, "Enviar" desliga e aparece abaixo da caixa: "{nome} não está mais na mesa. Escolha para quem vai o sussurro ou volte para Todos." **Nunca volta sozinho para Todos.**

**Mensagem sussurrada no feed e na Conversa:**
- Contorno: o contêiner inteiro da mensagem ganha borda tracejada de 1px `--whisper-border`, `rounded-lg`. Na narração, a borda vai no próprio bloco `bg-card` (padding da Fase 1). Na ação, na fala e na mensagem da Conversa, a linha inteira fica dentro do contorno com padding `sm`.
- Primeira linha dentro do contorno (Label 400, `--muted-foreground`, ícone `Lock` 16px), sempre dizendo **de quem** veio (decisão da autora, revisão 3), conforme quem lê:
  - Autor: "Seu sussurro para Marina" / "Seu sussurro para Marina e Bia"
  - Destinatário (inclusive o mestre, quando é destinatário): "Sussurro de Lucas para você" / "Sussurro de Lucas para você e Bia"
  - Mestre que não é destinatário: "Sussurro de Lucas para Marina" (sem sufixo; o "você vê porque mestra a mesa" saiu, decisão da autora. O lembrete do lado do jogador, "O mestre vê todos os sussurros da mesa.", continua no popover "Para:")
  - Nomes juntados com `Intl.ListFormat('pt-BR', { type: 'conjunction' })` ("Marina, Bia e Caio"), todos listados, quebrando linha se preciso.
- Na mesma linha, à direita, para quem **não** é o autor: botão de texto (`link`, Label) "Responder em sussurro" (ícone `Reply`). Ele põe no compositor de onde veio a mensagem (história ou Conversa) o destino "autor + outros destinatários, menos eu" e leva o foco à caixa.
- Texto para leitor de tela no começo do artigo: a mesma frase da linha, com ponto final ("Sussurro de Lucas para você.").
- O tipo continua dito pelo próprio layout da Fase 1 (narração dourada, ação roxa, fala azul): uma narração sussurrada é uma narração com contorno.

### Abas "História | Sussurros" do mestre (decisão da autora, revisão 3)

Para o mestre conseguir focar nos sussurros sem que a conversa particular dos jogadores tome a história. **Só o feed da história**; a Conversa (OOC) continua com os sussurros no meio, como está. É só filtro no cliente do que o mestre já recebe: o servidor e o `visibleTo` não mudam.

**Barra de abas** (só o mestre; jogadores não veem barra e o feed começa no topo da coluna): `Tabs` do Radix/shadcn (o mesmo `tabs` já listado, sem dependência nova), 48px, `border-b`, `bg-background`, no topo da coluna do feed, à direita do trilho e abaixo do cabeçalho; gatilhos alinhados à coluna de 720px, mesmo estilo das abas da coluna da mesa (selecionada `--foreground` com filete de 2px `--foreground`; não selecionada `--muted-foreground`). A lista de sessões aberta (`z-30`) passa por cima dela. Aba padrão ao abrir a mesa: "História"; o app lembra a última por mesa enquanto está aberto. O compositor da história fica embaixo e funciona igual nas duas abas.

**O que é "sussurro só entre jogadores":** o mestre não é o autor nem um dos destinatários; ele só recebe porque lê todos os sussurros (D-01). Exemplo: Lucas sussurra só para Marina. Um sussurro que inclui o mestre (Lucas para o mestre, ou o mestre para Lucas) **não** é desse tipo: é para o mestre agir na cena.

**Aba "História" (padrão):**
- Sussurros que incluem o mestre ficam no lugar, com o contorno tracejado, como em "Mensagem sussurrada".
- Sussurros só entre jogadores **não mostram o texto**: viram uma linha compacta no ponto em que aconteceram, com o visual da linha de sistema (centralizada, Label 400, `--muted-foreground`, ícone `Lock` 16px): "Lucas e Marina estão sussurrando · Ver". Nomes = autor + destinatários, com `Intl.ListFormat`.
- Sussurros só entre jogadores **seguidos** (sem outra linha da história no meio) e entre **as mesmas pessoas** (mesmo conjunto autor + destinatários) viram uma linha só, com a contagem: "Lucas e Marina estão sussurrando (3) · Ver".
- "Ver" é um botão de texto (`link`, Label): troca para a aba "Sussurros", rola até o primeiro sussurro daquela linha e o destaca com fundo `--accent` por 2 s (some com fade de 150ms; sem fade com `prefers-reduced-motion`). O foco vai para esse sussurro (`tabIndex={-1}`). Nome acessível: "Ver sussurros de Lucas e Marina".
- Essas linhas contam como linhas novas para a regra de rolagem ("Novas mensagens").

**Aba "Sussurros":**
- Mostra **todos** os sussurros da sessão que está sendo lida, inclusive os que incluem o mestre, em ordem cronológica, com a mesma anatomia e contorno, divisória de dia, paginação e "Novas mensagens" do feed.
- O mestre responde dali com o "Responder em sussurro" de sempre (põe o destino no compositor da história e leva o foco a ele).
- **Contador na aba:** quantos sussurros só entre jogadores o mestre ainda não viu nesta sessão: "Sussurros" + pílula **neutra** (`bg-secondary`, texto `--foreground`, Label 600, 20px, "1"…"9", "9+"). Nome acessível: "Sussurros, {n} novos" / "Sussurros, 1 novo". **Por que neutro e não o acento:** esses sussurros não são para o mestre e não pedem ação dele; o acento fica para o que pede atenção (o contador da Conversa e "Novas mensagens"), e assim o orçamento de 10% não cresce.
- Um sussurro conta como visto quando aparece na tela com a aba "Sussurros" ativa (a lista a até 80px do fim ou o próprio sussurro destacado por "Ver"). O que já foi visto fica guardado no aparelho (preferências do app, por mesa e por sessão); nada vai ao servidor.
- Estado vazio: "Nenhum sussurro nesta sessão." (Label, `--muted-foreground`, centralizado, respiro `2xl`).

### Edição (D-09 a D-12)

**Quem e o quê:** o autor edita as próprias mensagens de texto (narração, ação, fala, Conversa), sem prazo, inclusive em sussurro. Só o texto muda; tipo e destino ficam (D-12). Linhas de sistema não têm edição.

**Sessão encerrada não aceita edição** (decisão da autora, 2026-12-17; a leitura anterior deixava editar): as mensagens da história de uma sessão encerrada ficam só para leitura, e o botão de editar **não aparece** nelas. Elas voltam a ser editáveis se a sessão for reaberta (D-16: só a última encerrada, enquanto nenhuma outra foi aberta depois). O servidor também recusa a edição; não basta esconder o botão.
- Se uma edição estiver aberta quando a sessão for encerrada (ao vivo), a caixa fecha, o texto digitado fica no `Textarea` só para copiar, e aparece "A sessão foi encerrada e a mensagem não pode mais ser editada." (`--muted-foreground`) com "Fechar edição".
- A **Conversa** fica fora dos capítulos (D-08), então as mensagens dela continuam editáveis a qualquer momento.
- A marca "editada" e o diálogo de versões (D6) continuam funcionando em sessão encerrada, porque são só leitura.

**Botão de editar:** só nas minhas mensagens, no fim do cabeçalho da mensagem. Segue a regra das **opções de mensagem** (decisão da autora em 2026-12-24, no teste da fase; antes era sempre visível): botão `ghost` de ícone `Pencil`, `--muted-foreground` (hover `--foreground`), 32px no desktop / 44px no toque, `aria-label` "Editar mensagem" + Tooltip "Editar".

**Opções de mensagem (vale para o lápis e para toda opção futura de uma mensagem):** ficam escondidas, sem mudar o layout nem aceitar clique, e aparecem:
- com o **mouse** sobre a mensagem;
- quando o **teclado** chega na opção (Tab);
- no **toque**, ao segurar a mensagem por 0,5 s. Continuam à vista até um toque fora dela; arrastar para rolar não conta.
- No toque, a mensagem que tem opções não seleciona texto (é o mesmo gesto). Por isso ela ganha **"Copiar texto"** (ícone `Copy`, 44px, antes do lápis), que copia a mensagem inteira: `Check` por 2 s e "Copiado!" para leitor de tela; se falhar, "Não deu para copiar." (`--destructive`) no cabeçalho. Com o mouse o botão não existe, porque o texto se seleciona normalmente. As mensagens sem opções continuam selecionáveis.
- **Quando houver mais opções (decisão da autora, 2026-12-24, para uma próxima UI-SPEC):** no toque, segurar a mensagem a destaca das outras: o fundo escurece e fica um pouco desfocado, e um menu pequeno com as opções abre acima ou abaixo da mensagem. Com só Copiar texto e Editar, fica como está: a autora testou e funciona bem.
- O menu também resolve um limite de hoje: na narração editada, em tela de celular, os ícones não cabem ao lado de "editada" e descem para uma segunda linha, que fica vazia enquanto estão escondidos.
- No código: opção nova entra em `MessageActions`; `MessageArticle` em volta da mensagem, `MESSAGE_ACTION` e `MESSAGE_ACTION_CLASS` (`features/feed/messageAction.ts`) no botão.

**Edição no lugar:**
- O texto da mensagem vira um `Textarea` do mesmo tamanho de fonte do texto original (Body 16/24 na história, Label 14/20 na Conversa), preenchido, com o cursor no fim, 1 a 12 linhas.
- Abaixo: à esquerda, "Enter salva · Esc descarta" (Label, `--muted-foreground`); à direita, "Descartar edição" (`ghost`) e "Salvar edição" (primário; no envio "Salvando…" com `Loader2`). Botões 44px.
- Contador de 8.000 com as regras da Fase 1. "Salvar edição" desliga com texto igual ao atual, vazio, acima do limite ou sem conexão (depois da carência de 3 s).
- Texto vazio: abaixo da caixa, "A mensagem não pode ficar vazia. Para desistir, use Descartar edição." (`--destructive`).
- Esc ou "Descartar edição" descarta sem perguntar (a mensagem original continua lá).
- Falhou: o texto fica na caixa, aparece "Não foi possível salvar a edição. Seu texto continua aqui." + "Tentar de novo" (mesmo `clientCmdId`).
- Uma edição por vez: clicar em "Editar" em outra mensagem fecha a edição aberta se o texto dela não mudou; se mudou, o foco volta para a edição aberta.
- Salvou: a caixa some, o texto novo aparece no lugar, a marca "editada" aparece e o foco volta para o botão de editar daquela mensagem.

**Marca "editada"** (para todos que receberam a mensagem):
- No cabeçalho, depois do horário: "· editada" como botão de texto (Label 400, `--muted-foreground`, sublinhado no hover e no foco), Tooltip "Editada em {data}, {hora}", `aria-label` "Mensagem editada. Ver versões".
- Abre D6.

**Edição chegando ao vivo:** o texto troca no lugar, sem animação, sem mudar a posição da rolagem e sem "Novas mensagens". Se a pessoa estiver com D6 aberto daquela mensagem, a lista de versões se atualiza.

### D6 Versões da mensagem (D-10)

**Decisão da autora, 2026-12-17 (D-10):** um `Dialog`, não um popover, porque uma versão pode ter até 8.000 caracteres e precisa de rolagem confortável.

- `Dialog` compacto (decisão da autora, revisão 3), 560px, padding `md` (16px).
- **Sem título visível.** O `DialogTitle` "Versões da mensagem" continua no código, escondido com `sr-only` (o Radix exige título para leitor de tela).
- Primeira linha: a descrição "Todo mundo que recebeu esta mensagem pode ver as versões anteriores." (Label, `--muted-foreground`) e, na mesma linha, no canto superior direito, o botão de fechar: ícone `X` (`ghost`, área de clique de 44px, ícone 16px `--muted-foreground`, hover `--foreground`), `aria-label` e Tooltip "Fechar versões". Substitui o botão grande do rodapé (que sai). O `X` padrão do `DialogContent` do shadcn não é usado em duplicidade: fica só este.
- Lista da mais nova para a mais antiga, com `Separator` entre elas, área com altura máx. `70vh` e rolagem própria:
  - Cabeçalho de cada versão (Label 600): "Versão atual · {data}, {hora}" / "Versão de {data}, {hora}" / "Original · {data}, {hora}".
  - Texto no mesmo tamanho da mensagem (Body na história, Label na Conversa), `whitespace-pre-wrap`, `wrap-anywhere`, texto puro. Sem destacar diferenças (simples de ler; diferenças ficam para depois se a mesa pedir).
- Carregando (as versões vêm do servidor, filtradas por `visibleTo`): 3 Skeletons de linha no lugar da lista.
- Erro: "Não foi possível carregar as versões. Tente de novo." + botão `outline` "Tentar de novo".
- Sem rodapé. Esc fecha; o foco volta para a marca "editada" (sem mudança).

### D3 Código de recuperação (ACCS-05, D-20 a D-23)

**Por onde o mestre chega:** na aba Participantes, cada linha de **jogador** (não a do mestre) ganha, só para o mestre, um botão de ícone `MoreHorizontal` (`ghost`, 44px, sempre visível, `aria-label` "Opções de {nome}" + Tooltip "Opções"), que abre um `DropdownMenu` com um item: "Gerar código de recuperação" (ícone `KeyRound`). Abre D3.

`Dialog`, 480px, padding `lg`, título "Código de recuperação de {nome}".

**Sem código ativo:**
- Texto: "Use quando {nome} trocar de computador ou perder o acesso. O código vale uma vez, por 24 horas, e só devolve o lugar de {nome} nesta mesa."
- Aviso (Label, `--muted-foreground`, ícone `Info`): "No aparelho antigo, {nome} perde o lugar nesta mesa."
- Botão primário "Gerar código" ("Gerando…").

**Com código ativo:**
- Rótulo "Código" e o código em Display mono (`tracking-widest`), bloco `bg-secondary`, padding `md`; ao lado, `outline` "Copiar código" (`Copy`).
- Botão `secondary` de largura total "Copiar mensagem para {nome}", que copia:
  `{nome}, abre o app (ou {link}) e usa o código {código} em "Entrar com código". Ele devolve seu lugar na mesa "{mesa}" e vale até {data} às {hora}.`
- Validade (Label, `--muted-foreground`, ícone `Clock`): "Vale até {data} às {hora}, uma vez só."
- Rodapé (`Separator`): botão de texto destrutivo "Cancelar código" (`Ban`, `text-destructive`), com confirmação.
- Feedback de cópia, falha de cópia e erro de servidor: iguais ao D1 da Fase 1 ("Copiado!" por 2 s; texto selecionado + "Não deu para copiar automaticamente. Selecione o texto e use Ctrl+C."; "Não foi possível atualizar o código. Tente de novo.").
- Um código ativo por assento. Para trocar, cancela e gera outro.

### S2 Entrar numa mesa com código de recuperação (D-21, D-23, D-24)

Mesma tela, mesmo campo, para o iniciante não procurar outra (D-21).
- Abaixo do campo do código, texto auxiliar fixo (Label, `--muted-foreground`): "Recebeu um código de recuperação? Use este mesmo campo."
- **Prévia de recuperação** (mesmo cartão `bg-secondary` da prévia de convite, ícone `KeyRound`): "Este código devolve o lugar de **{nome do assento}** na mesa **{mesa}**."
  - Se este aparelho já tem um lugar novo nessa mesa (D-23), segunda linha: "Você volta a ser **{nome do assento}**, com seu histórico. O lugar que você criou depois (**{nome do assento novo}**) sai da lista de participantes."
- **Nome** (proposta do pesquisador — a autora ainda pode trocar; item de "Claude's Discretion"): o campo "Seu nome" **não aparece** com código de recuperação.
  - Aparelho sem identidade: ele nasce com o nome do assento recuperado.
  - Aparelho que já tem nome: aparece a linha "Você vai voltar como **{nome do aparelho}**." com "Trocar nome" (mesma regra da Fase 1: o nome do aparelho vale em todas as mesas).
- Botão primário **"Recuperar meu lugar"** ("Recuperando…") no lugar de "Entrar na mesa".
- Sucesso: abre S5 dessa mesa; a mesa aparece em "Minhas mesas" deste aparelho; a Conversa mostra "{nome} voltou à mesa em outro aparelho."
- Erros (no cartão de prévia, ícone `CircleAlert`, `--destructive`, antes do envio): ver Copywriting.

### Aparelho antigo depois da recuperação (D-22)

- **Com a mesa aberta quando o lugar muda:** o servidor fecha o socket; no lugar do feed aparece o estado centralizado "Seu lugar foi para outro aparelho" (texto em Copywriting) com o botão `outline` "Voltar para minhas mesas". A faixa de conexão não aparece (não é queda).
- **Abrindo a mesa depois** (pela lista ou por link): o mesmo estado.
- **Ao reabrir a última mesa na partida do app** (D-13 da Fase 1): vai para S4 com o aviso "Seu lugar na mesa {mesa} foi para outro aparelho." (em vez do aviso genérico da Fase 1).
- A mesa some de "Minhas mesas" deste aparelho. Se era a única, a rota mostra S1, como na Fase 1.

### Paginação (feed do capítulo e Conversa)

Item de "Claude's Discretion", com valores fixos:
- Abre com as **50** mensagens mais recentes (da sessão, ou da Conversa), posicionado no fim.
- Ao rolar até **200px** do topo, busca as 50 anteriores. Enquanto busca: 2 Skeletons de 56px no topo da lista e o texto oculto para leitor de tela "Carregando mensagens anteriores…". A posição de leitura **não pula** quando as mensagens antigas entram (âncora na primeira mensagem visível).
- Erro ao buscar: no topo, "Não foi possível carregar as mensagens anteriores." (Label, `--muted-foreground`) + botão de texto "Tentar de novo".
- Chegou ao começo: no feed do capítulo aparece a linha de início da sessão; na Conversa, a primeira linha de sistema ("{nome} criou a mesa.").
- **Sessão encerrada escolhida na lista de sessões** (abre no começo, ver "Trilho e lista de sessões"): carrega as **50 primeiras** mensagens, posicionado na linha "Sessão {n} começou", e busca as 50 seguintes ao chegar a 200px do fim, com os mesmos Skeletons embaixo, o texto oculto "Carregando mais mensagens…" e o erro "Não foi possível carregar as próximas mensagens." + "Tentar de novo". Rolando para cima a partir do começo não há nada a buscar.
- Sem virtualização nesta fase (ver UI Considerations).

### Reconexão e recuperação do que se perdeu (FEED-08, D-27)

O que a pessoa vê é o da Fase 1 ("Estados de conexão"), com dois ajustes:
- Depois de reconectar, o app recupera pelo `headSeq` tudo o que perdeu (mensagens, edições, sussurros para ela, mudanças de sessão, Conversa) e só então a faixa mostra "Conectado de novo." (quando a faixa chegou a aparecer). Nada de "X mensagens recuperadas".
- As mensagens recuperadas entram na ordem certa, sem duplicar. Se a pessoa estava a até 80px do fim, o feed segue; senão aparece "Novas mensagens". O contador de não lidas da Conversa se atualiza.
- Se, enquanto estava fora, o mestre abriu uma sessão nova, quem estava na sessão atual passa para a nova (mesma regra do "ao vivo").
- Se, enquanto estava fora, o lugar foi para outro aparelho: estado "Seu lugar foi para outro aparelho".

---

## Copywriting Contract

Tratamento da Fase 1: "você", frases curtas, sem jargão. O nome principal do painel é **"Conversa"** (proposta do pesquisador, mantida pela autora: "OOC" é jargão que o iniciante não conhece). "OOC" aparece **só como dica secundária** ao lado do nome, "Conversa (OOC)", em `--muted-foreground` e peso 400, na aba, nos botões do cabeçalho e nos nomes acessíveis, para quem já jogava pelo chat da IA reconhecer o canal (decisão da autora, 2026-12-17). Em nenhum outro lugar (placeholder, estados vazios, ajuda) a palavra aparece. "Sussurro" fica, explicado pela linha "só Fulano vê". Capítulo aparece como "Sessão", como no vault.

| Element | Copy |
|---------|------|
| Primary CTA (fase) | "Abrir Sessão {n}" (mestre; o que destrava a história). Outros primários novos: "Encerrar e abrir a Sessão {n+1}" (D4 com sessão aberta), "Salvar edição", "Salvar título", "Gerar código" (recuperação), "Recuperar meu lugar" (S2) |
| Empty state heading (mesa sem sessão, mestre) | "A mesa está pronta" |
| Empty state body (mesa sem sessão, mestre) | "Convide o grupo e abra a Sessão 1 quando quiser começar a história." + "Abrir Sessão 1" (primário) e "Convidar jogadores" (`outline`) |
| Empty state (mesa sem sessão, jogador) | Título "A história ainda não começou" · texto "Quando o mestre abrir a Sessão 1, a história aparece aqui. Enquanto isso, dá para conversar com o grupo na Conversa." |
| Empty state (sessão aberta sem mensagem) | Título "A Sessão {n} começou" · mestre: "Escreva a primeira narração quando quiser." · jogador: "Quando o mestre narrar, a história aparece aqui. Você já pode escrever o que sua personagem faz." |
| Empty state (sessão encerrada sem mensagem) | "Nenhuma mensagem nesta sessão." |
| Empty state (Conversa) | Título "Conversa da mesa" · texto "Aqui é a conversa fora da história: dúvidas de regra, combinados, horários. O que vai aqui não entra na história." (a linha "{nome} criou a mesa." já fica acima, então a lista nunca está totalmente vazia) |
| Error state (carregar sessão) | Título "Não foi possível carregar esta sessão" · texto "Verifique sua internet e tente de novo." · botão "Tentar de novo" (`outline`; o primário da tela continua sendo "Enviar") |
| Error state (mensagens anteriores) | "Não foi possível carregar as mensagens anteriores." + "Tentar de novo" |
| Error state (envio na Conversa) | "Não foi possível enviar. Seu texto continua aqui." + "Tentar de novo" (mesma copy da história) |
| Error state (abrir sessão, D4) | "Não foi possível abrir a sessão. Tente de novo." |
| Error state (encerrar ou reabrir sessão) | "Não foi possível mudar a sessão. Tente de novo." (Label `--destructive`, com "Tentar de novo", logo acima dos botões de onde veio o pedido: dentro do AlertDialog de encerrar, que continua aberto, ou no aviso do compositor / rodapé da lista para reabrir) |
| Dica de Participantes (mudança só da porta de entrada) | "Use Convidar, no menu ⋯ do canto de cima, para chamar o grupo." (antes: "Use Convidar para chamar o grupo.") |
| Error state (lista de sessões) | "Não foi possível carregar as sessões." + "Tentar de novo" |
| Error state (próximas mensagens, sessão encerrada aberta no começo) | "Não foi possível carregar as próximas mensagens." + "Tentar de novo" |
| Error state (título, D5) | "Não foi possível salvar o título. Tente de novo." |
| Error state (pedir a próxima sessão) | "Não foi possível enviar o pedido. Tente de novo." |
| Empty state (aba Sussurros do mestre) | "Nenhum sussurro nesta sessão." |
| Error state (salvar edição) | "Não foi possível salvar a edição. Seu texto continua aqui." + "Tentar de novo" |
| Error state (edição vazia) | "A mensagem não pode ficar vazia. Para desistir, use Descartar edição." |
| Error state (versões, D6) | "Não foi possível carregar as versões. Tente de novo." + "Tentar de novo" |
| Error state (destinatário saiu) | "{nome} não está mais na mesa. Escolha para quem vai o sussurro ou volte para Todos." |
| Error state (código de recuperação vencido) | "Este código de recuperação venceu. Peça um novo para quem mestra a mesa." |
| Error state (código de recuperação já usado) | "Este código de recuperação já foi usado. Se não foi você, fale com quem mestra a mesa." |
| Error state (código de recuperação cancelado) | "Este código de recuperação foi cancelado. Peça um novo para quem mestra a mesa." |
| Error state (código não existe) | A copy da Fase 1 ("Não encontramos uma mesa com o código {código}. Confira se digitou certo: os códigos não usam 0, O, 1, I nem L.") vale para os dois tipos de código |
| Error state (gerar ou cancelar código, D3) | "Não foi possível atualizar o código. Tente de novo." |
| Error state (lugar foi para outro aparelho, S5) | Título "Seu lugar foi para outro aparelho" · texto "Alguém usou um código de recuperação para levar seu lugar na mesa {mesa} para outro aparelho. Se não foi você, fale com quem mestra a mesa." · botão "Voltar para minhas mesas" |
| Error state (lugar foi para outro aparelho, S4) | "Seu lugar na mesa {mesa} foi para outro aparelho." |
| Destructive confirmation | Cancelar código de recuperação: título "Cancelar o código de {nome}?" · texto "O código {código} para de funcionar na hora. {nome} continua na mesa no aparelho de agora." · botões "Manter código" (`outline`) / "Cancelar código" (`--destructive-strong`) |
| Confirmation (não destrutiva) | Abrir a próxima com sessão aberta (D4, rodapé da lista): título "Abrir Sessão {n+1}?" · aviso "A Sessão {n}: {título} vai ser encerrada. Depois disso, ela não pode ser reaberta." · botões "Continuar na Sessão {n}" (`outline`) / "Encerrar e abrir a Sessão {n+1}" (primário) |
| Destructive confirmation (visual destrutivo, copy calma) | Encerrar sessão (item vermelho do menu "⋯"; decisão da autora, revisão 3): título "Encerrar a Sessão {n}?" · texto "Ninguém escreve mais na história até você abrir a próxima sessão ou reabrir esta. A Conversa continua aberta." · botões "Continuar a sessão" (`outline`) / "Encerrar sessão" (`--destructive-strong`, como "Revogar convite"). A copy fica sem alarme porque encerrar tem volta por "Reabrir" (D-16). Reabrir não pede confirmação (é o caminho de volta). Editar e descartar edição não pedem confirmação (a versão anterior fica guardada) |

**Demais strings da fase** (para o `strings.ts`; chaves em inglês, decididas pelo planner):

| Lugar | Copy |
|-------|------|
| Abas / cabeçalho | "Conversa" + dica "(OOC)" (duas strings separadas, porque têm estilos diferentes) · Tooltip "Conversa (OOC)" · "Participantes · {n}" · `aria-label` "Conversa (OOC), {n} mensagens novas" / "Conversa (OOC), 1 mensagem nova" · pílula "{n}" / "9+" |
| Conversa | `aria-label` da lista "Conversa da mesa" · placeholder "Escreva para a mesa…" · `aria-label` da caixa "Mensagem na Conversa" · botão `aria-label` "Enviar na Conversa", Tooltip "Enviar" · sistema "{nome} criou a mesa." / "{nome} entrou na mesa." / "{nome} voltou à mesa em outro aparelho." |
| Trilho de sessões | `aria-label` "Sessões. Você está lendo a {nome}, aberta" / "…, encerrada" / "Sessões. Nenhuma sessão ainda" · Tooltip "Sessões" · número "{n}" |
| Lista de sessões | `aria-label` da `nav` "Sessões da mesa" · título "Sessões" · "Sessão {n}" · "Sessão {n}: {título}" · badge "aberta" · "aberta desde {data}" · "{data}" · "{dia} a {dia} de {mês}" (ou datas completas quando o mês muda: "30 de novembro a 2 de dezembro") · "Trocar título da Sessão {n}" (Tooltip "Trocar título") · rodapé "Abrir Sessão {n}" · "Reabrir Sessão {n}" · "Nenhuma sessão ainda." · "Não foi possível carregar as sessões." · "Tentar de novo" |
| Linhas de sessão | "Sessão {n} começou · {data}, {hora}" · "Sessão {n} encerrada · {data}, {hora}" · "{mestre} reabriu a sessão · {data}, {hora}" |
| Aviso do compositor | as 5 frases da tabela "Compositor da história fora de uma sessão aberta" · "Abrir Sessão {n}" · "Reabrir Sessão {n}" · "Ir para a Sessão {n}" · jogador: "Pedir a próxima sessão" · "Enviando…" · "Pedido enviado" · "Não foi possível enviar o pedido. Tente de novo." |
| Pedido de próxima sessão (texto da mensagem enviada na Conversa) | "Estou disponível para jogar. Mestre, pode abrir a próxima sessão?" |
| Abas do mestre no feed | "História" · "Sussurros" + pílula neutra "{n}" / "9+" · nome acessível "Sussurros, 1 novo" / "Sussurros, {n} novos" · linha "{nomes} estão sussurrando · Ver" / "{nomes} estão sussurrando ({n}) · Ver" · nome acessível de "Ver": "Ver sussurros de {nomes}" · vazio "Nenhum sussurro nesta sessão." |
| D4 | "Abrir a Sessão {n}" · "Título da sessão (opcional)" · placeholder "Ex.: O porão" · "Aparece como “Sessão {n}: O porão”. Dá para trocar depois." · "Voltar" · "Abrir Sessão {n}" · "Abrindo…" · com sessão aberta: "Abrir Sessão {n+1}?" · "A Sessão {n}: {título} vai ser encerrada. Depois disso, ela não pode ser reaberta." / "A Sessão {n} vai ser encerrada. Depois disso, ela não pode ser reaberta." · "Continuar na Sessão {n}" · "Encerrar e abrir a Sessão {n+1}" |
| M1 Menu "⋯" | `aria-label` "Mais opções da mesa" · Tooltip "Mais opções" · itens "Convidar" · "Encerrar Sessão {n}" (vermelho) · confirmação "Encerrar a Sessão {n}?" / "Continuar a sessão" / "Encerrar sessão" (copy de antes; botão agora destrutivo) |
| Participantes (dica) | "Use Convidar, no menu ⋯ do canto de cima, para chamar o grupo." (substitui `participants.noPlayersGmHint`) |
| D5 | "Título da Sessão {n}" · "Título" · "Deixe vazio para ficar só “Sessão {n}”." · "Manter título" · "Salvar título" · "Salvando…" |
| Para: | "Para: Todos" · "Para: {nome}" · "Para: {nome} e {nome}" · "Para: {primeiro nome} +{n}" · "Para: escolha alguém" · Tooltip e `aria-label` "Para quem vai a mensagem: {todos os nomes | Todos}" · "Voltar para Todos" · popover "Quem vê esta mensagem?" · "Todos" · "Só para:" · badge "Mestre" · "O mestre vê todos os sussurros da mesa." · desligado "Ainda não tem ninguém para receber um sussurro." |
| Compositor em sussurro | jogador: "Sussurro: só os selecionados e o mestre veem." · jogador só para o mestre: "Sussurro: só o mestre vê." · mestre: "Sussurro: só os selecionados veem." · `aria-label` "Enviar sussurro" |
| Mensagem sussurrada | autor: "Seu sussurro para {nomes}" · destinatário: "Sussurro de {autor} para você" / "Sussurro de {autor} para você e {nomes}" · mestre fora dos destinatários: "Sussurro de {autor} para {nomes}" · "Responder em sussurro" |
| Edição | `aria-label` "Editar mensagem", Tooltip "Editar" · "Enter salva · Esc descarta" · "Descartar edição" · "Salvar edição" · "Salvando…" · marca "editada" · Tooltip "Editada em {data}, {hora}" · `aria-label` "Mensagem editada. Ver versões" |
| D6 | título só para leitor de tela "Versões da mensagem" · "Todo mundo que recebeu esta mensagem pode ver as versões anteriores." · "Versão atual · {data}, {hora}" · "Versão de {data}, {hora}" · "Original · {data}, {hora}" · botão `X` com `aria-label`/Tooltip "Fechar versões" |
| D3 | "Opções de {nome}" · "Opções" · "Gerar código de recuperação" · "Código de recuperação de {nome}" · "Use quando {nome} trocar de computador ou perder o acesso. O código vale uma vez, por 24 horas, e só devolve o lugar de {nome} nesta mesa." · "No aparelho antigo, {nome} perde o lugar nesta mesa." · "Gerar código" · "Gerando…" · "Código" · "Copiar código" · "Copiar mensagem para {nome}" · "Copiado!" · "Vale até {data} às {hora}, uma vez só." · "Cancelar código" · confirmação "Cancelar o código de {nome}?" / "Manter código" / "Cancelar código" |
| Mensagem de recuperação copiada | `{nome}, abre o app (ou {link}) e usa o código {código} em "Entrar com código". Ele devolve seu lugar na mesa "{mesa}" e vale até {data} às {hora}.` |
| S2 | auxiliar "Recebeu um código de recuperação? Use este mesmo campo." · prévia "Este código devolve o lugar de **{nome}** na mesa **{mesa}**." · "Você volta a ser **{nome}**, com seu histórico. O lugar que você criou depois (**{nome novo}**) sai da lista de participantes." · "Você vai voltar como **{nome}**." · "Recuperar meu lugar" · "Recuperando…" |
| Paginação | leitor de tela "Carregando mensagens anteriores…" / "Carregando mais mensagens…" · "Não foi possível carregar as próximas mensagens." |

Plural: "1 mensagem nova" / "{n} mensagens novas"; "Sussurros, 1 novo" / "Sussurros, {n} novos"; "Para: Marina +2" (3 a 6 pessoas: primeiro nome + quantos faltam). Listas de nomes com `Intl.ListFormat('pt-BR')`; datas e horas com `Intl.DateTimeFormat('pt-BR')`. Os códigos de erro novos do servidor (ex.: `recovery_expired`, `recovery_used`, `recovery_revoked`, `seat_moved`, `no_open_chapter`, `not_author`) entram no `errorText` com a copy acima; nenhum texto em inglês chega à tela.

---

## UI Considerations

Applicable state considerations resolved: 47 covered, 8 backstop, 1 unresolved

Superfícies sondadas: feed do capítulo, trilho e lista de sessões, Conversa, compositor da história, compositor da Conversa, popover "Para:", mensagem sussurrada, edição no lugar, D3, D4, D5, D6, S2 com recuperação, S5 do aparelho antigo, cabeçalho e abas, abas "História | Sussurros" do mestre, "Pedir a próxima sessão". Dispensadas, com motivo: `zero-one-many` e `partial` não se aplicam a D4, D5 e à edição (um registro só); `overflow` do título em D4/D5 se resume a 60 caracteres num `Input`; `populated` de D3 é um código só.

| Category | Element(s) | Status | Resolution / Reason |
|----------|------------|--------|---------------------|
| empty | Feed, mesa sem nenhuma sessão | ✅ covered | Mestre vê "A mesa está pronta" com "Abrir Sessão 1" e "Convidar jogadores"; jogador vê "A história ainda não começou" apontando para a Conversa; compositor mostra o aviso do papel |
| empty | Feed, sessão aberta sem mensagem | ✅ covered | Linha de início + "A Sessão {n} começou" com texto por papel; compositor liberado |
| empty | Feed, sessão encerrada sem mensagem | ✅ covered | Linhas de início e fim + "Nenhuma mensagem nesta sessão." |
| empty | Conversa | ✅ covered | Linha "{nome} criou a mesa." + título "Conversa da mesa" com a explicação do que vai ali |
| empty | Popover "Para:" sem outro participante | ✅ covered | Botão "Para:" desligado com o Tooltip "Ainda não tem ninguém para receber um sussurro." |
| empty | D3 sem código ativo | ✅ covered | Explicação, aviso do aparelho antigo e "Gerar código" |
| empty | Lista de sessões, mesa sem sessão | ✅ covered | O trilho mostra só o ícone, com `aria-label` "Sessões. Nenhuma sessão ainda"; a lista aberta mostra "Nenhuma sessão ainda." e, para o mestre, "Abrir Sessão 1" no rodapé |
| loading | Lista de sessões | ✅ covered | 3 Skeletons de 56px no lugar das linhas; o trilho mostra só o ícone até a sessão lida ser conhecida |
| error | Lista de sessões | ✅ covered | "Não foi possível carregar as sessões." + "Tentar de novo" dentro da lista; o feed já carregado continua |
| populated | Lista de sessões com várias sessões | ✅ covered | Mais nova no topo; a lida com fundo `--accent`, filete de 2px e `aria-current`; a aberta com badge "aberta"; lápis do mestre em cada linha; rodapé do mestre sempre com "Abrir Sessão {n+1}" e, sem sessão aberta e valendo D-16, "Reabrir Sessão {n}" |
| empty | Menu "⋯" para jogadores | ✅ covered | Nesta fase todos os itens são do mestre: o gatilho não aparece para jogadores (nenhum menu vazio) |
| populated | Menu "⋯" do mestre | ✅ covered | "Convidar" (abre D1) sempre; separador e "Encerrar Sessão {n}" em vermelho (`--destructive`) só com sessão aberta, com a confirmação "Encerrar a Sessão {n}?" e botão destrutivo |
| partial | Abrir a próxima com sessão aberta (D-16 emendado) | ✅ covered | "Abrir Sessão {n+1}" no rodapé da lista abre D4 com o título "Abrir Sessão {n+1}?", o aviso de que a {n} vai ser encerrada e não pode ser reaberta, e os botões "Continuar na Sessão {n}" / "Encerrar e abrir a Sessão {n+1}"; sem sessão aberta, D4 abre direto |
| loading | Abrir a mesa / trocar de sessão | ✅ covered | Skeleton do feed da Fase 1 (bloco de 96px + duas linhas de 56px) no lugar do feed |
| loading | Mensagens anteriores (feed e Conversa) | ✅ covered | 2 Skeletons de 56px no topo e texto oculto "Carregando mensagens anteriores…"; a leitura não pula |
| loading | D6 versões | ✅ covered | 3 Skeletons de linha no lugar da lista |
| loading | Prévia do código de recuperação (S2) | ✅ covered | Skeleton de 1 linha no lugar do cartão, como a prévia de convite |
| loading | Botões de envio novos | ✅ covered | Botão desligado com `Loader2` e gerúndio: "Abrindo…", "Salvando…", "Gerando…", "Recuperando…" |
| loading | Conversa e participantes ao abrir a mesa | ✅ covered | Conversa usa o Skeleton de 56px (2 linhas); Participantes, os 3 Skeletons de linha da Fase 1 |
| error | Carregar sessão | ✅ covered | "Não foi possível carregar esta sessão" + "Tentar de novo" no lugar do feed |
| error | Mensagens anteriores | ✅ covered | Linha no topo com "Tentar de novo"; o que já estava carregado continua |
| error | Envio na Conversa | ✅ covered | Texto fica na caixa, copy da Fase 1, "Tentar de novo" com o mesmo `clientCmdId` |
| error | Abrir, encerrar, reabrir sessão, título | ✅ covered | Copy própria dentro do diálogo (D4, D5, AlertDialog de encerrar, que continua aberto) ou acima dos botões de onde veio o pedido (rodapé da lista de sessões ou aviso do compositor, para reabrir); o estado anterior continua na tela |
| error | Salvar edição | ✅ covered | Texto fica na caixa, "Não foi possível salvar a edição…" + "Tentar de novo" |
| partial | Edição em sessão encerrada | ✅ covered | Sem botão de editar nas mensagens da história de sessão encerrada, e o servidor recusa; volta com a sessão reaberta. Edição aberta quando a sessão é encerrada ao vivo: a caixa fecha com o texto disponível para copiar e o aviso "A sessão foi encerrada e a mensagem não pode mais ser editada." A Conversa continua editável (decisão da autora) |
| error | D6 versões | ✅ covered | "Não foi possível carregar as versões. Tente de novo." + "Tentar de novo" |
| error | Destinatário do sussurro saiu da mesa | ✅ covered | "Para: escolha alguém" com borda `--destructive`, "Enviar" desligado e a frase do nome; nunca vira Todos sozinho |
| error | Código de recuperação vencido, usado, cancelado, inexistente | ✅ covered | Copy própria no cartão de prévia, antes do envio |
| error | Gerar ou cancelar código (D3) | ✅ covered | "Não foi possível atualizar o código. Tente de novo." dentro do D3; cópia falhando usa o padrão do D1 |
| error | Aparelho antigo depois da recuperação | ✅ covered | S5 mostra "Seu lugar foi para outro aparelho" com "Voltar para minhas mesas"; na partida, S4 com aviso; sem faixa de conexão |
| populated | Feed do capítulo com os três tipos, sussurros e edições | ✅ covered | Anatomia da Fase 1 (ação agora em `#C7A3E0`) + contorno tracejado com a linha de quem para quem ("Seu sussurro para…", "Sussurro de Lucas para…") + marca "editada" no cabeçalho |
| populated | Aba "História" do mestre com sussurros só entre jogadores | ✅ covered | Cada sussurro só entre jogadores vira a linha "{nomes} estão sussurrando · Ver" no ponto em que aconteceu, sem o texto; seguidos e entre as mesmas pessoas viram uma linha com "({n})"; sussurros que incluem o mestre ficam no lugar com contorno |
| empty | Aba "Sussurros" do mestre | ✅ covered | "Nenhum sussurro nesta sessão." centralizado |
| populated | Aba "Sussurros" do mestre | ✅ covered | Todos os sussurros da sessão lida, inclusive os com o mestre, em ordem, com contorno, "Responder em sussurro", paginação e "Novas mensagens"; compositor da história embaixo |
| zero-one-many | Contador da aba "Sussurros" | ✅ covered | 0 = sem pílula; "1"…"9", "9+"; pílula neutra `bg-secondary`; nome acessível "Sussurros, 1 novo" / "Sussurros, {n} novos"; conta só sussurros entre jogadores ainda não vistos |
| empty | Abas do mestre para jogadores | ✅ covered | Jogador não vê a barra "História \| Sussurros"; o feed dele começa no topo da coluna |
| partial | "Pedir a próxima sessão" (jogador, sessão encerrada e nenhuma aberta) | ✅ covered | Envia "Estou disponível para jogar. Mestre, pode abrir a próxima sessão?" na Conversa; "Enviando…" durante, "Pedido enviado" desligado depois (só neste aparelho, até abrir uma sessão); falha mostra "Não foi possível enviar o pedido. Tente de novo." |
| populated | Conversa com mensagens, sussurros e linhas de sistema | ✅ covered | Linhas compactas Label 14/20 sem avatar; sussurro com o mesmo contorno; sistema centralizado |
| populated | D6 com várias versões | ✅ covered | Diálogo compacto (padding 16px, sem título visível, `X` "Fechar versões" no canto): da mais nova à original, com cabeçalho e data, separadas por `Separator`, rolagem própria |
| partial | Formulário de S2 com código de recuperação | ✅ covered | O campo de nome não aparece; aparelho com nome mostra "Você vai voltar como…"; aparelho sem identidade usa o nome do assento |
| partial | Sessão encerrada e reaberta | ✅ covered | A linha de fim anterior fica, a linha "{mestre} reabriu a sessão" entra no ponto em que aconteceu |
| overflow | Feed de sessão longa / Conversa longa | ✅ covered | Paginação de 50 em 50 ao chegar a 200px do topo, com âncora de leitura |
| overflow | Lista de sessões com muitas sessões | ✅ covered | A lista ocupa a altura do trilho e rola sozinha, mais nova no topo; o rodapé do mestre fica fixo embaixo |
| overflow | Sessão encerrada aberta no começo | ✅ covered | Carrega as 50 primeiras e busca as 50 seguintes ao chegar a 200px do fim, com Skeletons embaixo e "Não foi possível carregar as próximas mensagens." no erro |
| overflow | Popover "Para:" | ✅ covered | No máximo 6 linhas de participante (mesa de 7 assentos); lista com altura máx. 320px e rolagem |
| zero-one-many | Contador de não lidas | ✅ covered | 0 = sem pílula; "1"…"9"; "9+"; `aria-label` "Conversa (OOC), 1 mensagem nova" / "Conversa (OOC), {n} mensagens novas"; com a aba "Conversa (OOC)" ativa e a lista a até 80px do fim, a pílula não aparece |
| zero-one-many | Destinatários do sussurro | ✅ covered | Botão: "Para: Marina", "Para: Marina e Bia", 3+ vira "Para: Marina +2"; Tooltip e `aria-label` listam todos; linha da mensagem lista todos com `Intl.ListFormat` ("Marina", "Marina e Bia", "Marina, Bia e Caio") |
| long-text | Título de sessão de 60 caracteres | 🧪 backstop | Teste visual: na linha da lista de 280px, até 2 linhas e depois reticências, nome completo no `title`, sem empurrar o lápis do mestre para fora; badge "aberta" quebra para baixo em vez de estourar |
| unclassified | Trilho de sessões (hover, clique, toque, teclado) | 🧪 backstop | Teste de componente com timers falsos: cursor de mouse que só atravessa o trilho (< 300 ms) não abre; parado 300 ms abre sem tirar o foco do compositor; sair por < 500 ms e voltar não fecha; clique e toque abrem na hora; Enter/Espaço abre e põe o foco na linha lida; Esc fecha e devolve o foco ao botão; a lista aberta não muda o `scrollTop` nem a largura do feed e fica abaixo de diálogos e popovers (`z-30` < `z-50`); com a lista aberta pelo hover e o foco no compositor da história, levar o mouse de volta para o compositor fecha a lista depois dos 500 ms, e o foco continua no compositor (ninguém digita embaixo da lista); com a lista aberta pelo hover, um clique na caixa do compositor (ou em "Enviar") fecha a lista na hora e é consumido (a caixa não ganha o foco por esse clique; "Enviar" não envia; o foco continua onde estava), e um segundo clique age normalmente. Decisão da autora; conferir no UAT se incomoda na prática |
| long-text | Linha "Sussurro de {autor} para…" e linha "{nomes} estão sussurrando" com 6 nomes de 32 caracteres | 🧪 backstop | Teste visual: a linha quebra dentro do contorno (ou centralizada, na linha do mestre), "Responder em sussurro" e "Ver" descem para a linha de baixo sem estourar a coluna de 720px nem a de 320px |
| unclassified | Filtro das abas "História \| Sussurros" do mestre | 🧪 backstop | Teste de componente: com sussurros Lucas→Marina (×3 seguidos), Lucas→mestre e mestre→Bia na mesma sessão, a aba "História" do mestre mostra uma linha "Lucas e Marina estão sussurrando (3) · Ver" sem o texto e os outros dois inline com contorno; a aba "Sussurros" mostra os cinco; "Ver" troca de aba, rola até o primeiro e o destaca com o foco nele; a contagem da aba começa em 3 e zera depois de vistos; o jogador não tem a barra; nenhum evento novo vai ao servidor |
| long-text | Mensagem de 8.000 caracteres na Conversa (320px) e em D6 | 🧪 backstop | Teste visual: palavra/URL de 300 caracteres sem espaço não cria rolagem horizontal na coluna de 320px nem no diálogo de 560px |
| long-text | Edição de mensagem longa | 🧪 backstop | Teste de unidade: o contador da edição usa a mesma função do `core` que o servidor; colar 8.100 caracteres mostra "8.100 / 8.000 · 100 acima do limite" e desliga "Salvar edição" |
| populated | Edição chegando ao vivo | 🧪 backstop | Teste de componente: um `message.edited` de outra pessoa troca o texto no lugar, não muda `scrollTop` e não mostra "Novas mensagens" |
| populated | Recuperação depois de queda (FEED-08) | 🧪 backstop | Teste: com eventos perdidos durante a queda (mensagem, edição, sussurro, abertura de sessão), a tela fica igual à de quem não caiu, sem linha duplicada; "Conectado de novo." só depois de aplicar a recuperação |
| loading | Sessão com milhares de mensagens já carregadas | ⚠ unresolved | Sem virtualização nesta fase; o planner assume que, rolando para cima, ninguém passa de ~1.000 mensagens renderizadas numa sessão. Medir no teste de dois computadores e abrir virtualização como trabalho futuro se travar |

**Considerações abertas (tempo real, privacidade e acessibilidade):**
- Tempo real: sessão aberta/encerrada ao vivo, edição ao vivo, recuperação por `headSeq` e lugar movido estão descritos em "Trilho e lista de sessões", "Edição" e "Reconexão".
- Privacidade na tela: a pré-visualização do sussurro só existe para quem o servidor mandou; a contagem de não lidas usa só o que chegou; a lista de destinatários nunca é inferida no cliente. As abas "História | Sussurros" do mestre só reorganizam o que o servidor já mandou para ele; nada muda no que cada assento recebe.
- Acessibilidade: tudo da Fase 1 (anel de foco de 2px, `Label` associado, `aria-describedby` nos erros, Radix prendendo o foco nos diálogos, contraste >= 4.5:1 em texto). Novos: abas (coluna da mesa e "História | Sussurros" do mestre) com o padrão `tablist` do Radix (setas trocam de aba); "Ver" leva o foco ao sussurro destacado; D6 mantém o `DialogTitle` só para leitor de tela e o `X` tem nome acessível; popover "Para:" com `fieldset`/`legend` "Quem vê esta mensagem?"; trilho de sessões com botão de verdade (`aria-expanded`, `aria-controls`), lista em `nav` rotulada, sessão lida com `aria-current`, e tudo que o hover faz também possível por clique, toque e teclado; "(OOC)" faz parte do nome acessível da aba e do botão; sussurro e "editada" lidos por extenso pelo leitor de tela; a Conversa é um segundo `role="log"` com rótulo próprio; o contorno de sussurro não é a única pista (ícone + texto).
- Movimento: nada novo além dos fades de 150ms da Fase 1 (diálogos, popover, menu); trocar de sessão e entrar mensagem antiga não anima.

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official | Fase 1: `button`, `input`, `label`, `textarea`, `card`, `badge`, `avatar`, `separator`, `skeleton`, `tooltip`, `dialog`, `alert-dialog`, `sheet`, `toggle-group`, `toggle`. **Novos na Fase 2:** `tabs`, `popover`, `checkbox`, `dropdown-menu` | not required |

Sem registros de terceiros (`components.json` → `"registries": {}`). Os quatro componentes novos usam primitivos que já estão no pacote `radix-ui` 1.8.4 instalado (`@radix-ui/react-tabs`, `-popover`, `-checkbox`, `-dropdown-menu` aparecem no `package-lock.json`), então **nenhuma dependência npm nova** entra por eles. Se o `shadcn view` de algum deles pedir outro pacote, isso volta para a aprovação da autora antes de instalar. Continua sem `sonner`/toast: todo feedback é inline.

---

## Research Sources

- Discord, threads em painel lateral ao lado do canal: https://techcrunch.com/2021/07/27/discord-threads · https://www.techradar.com/news/threads-are-finally-coming-to-discord · https://support.cci.drexel.edu/getting-connected/discord/discord-threads/ · pedido de painel lateral persistente no estilo Slack: https://support.discord.com/hc/it/community/posts/8896791676183-Side-panel-with-channel-thread-froum-thread-anywhere
- Slack, threads em painel à direita (padrão citado nas fontes acima): https://www.pcgamer.com/au/discord-is-adding-slack-style-conversation-threads
- Foundry VTT, sussurro com lista de destinatários e o mestre que não vê sussurros entre jogadores sem módulo: https://foundryvtt.com/article/chat/ · https://foundryvtt.wiki/en/basics/Chat · https://foundryvtt.com/packages/gm-see-whispers · https://foundryvtt.com/packages/dm-whisper-monitor
- Roll20, sussurro no chat: https://app.roll20.net/forum/permalink/7842922
- GitHub, marca "edited" que abre o histórico, visível para quem vê o comentário: https://docs.github.com/en/communities/moderating-comments-and-conversations/tracking-changes-in-a-comment · https://github.blog/changelog/2018-05-23-comment-edit-history/
- Pesquisa do projeto: `.planning/research/FEATURES.md` (OOC discreto e separado, sussurro com lista de destinatários, edição com marca, recuperação sem e-mail), `.planning/research/ARCHITECTURE.md` (`visibleTo`, `headSeq`, cursor de leitura, anti-pattern de filtrar no cliente)
- Código atual: `apps/desktop/components.json`, `src/index.css`, `src/strings.ts`, `src/routes/TableScreen.tsx`, `src/features/composer/Composer.tsx`, `src/features/feed/*`, `src/features/participants/ParticipantRow.tsx`, `package.json` e `package-lock.json` (pacote `radix-ui`)

---

## Checker Sign-Off

- [x] Dimension 1 Copywriting: PASS
- [x] Dimension 2 Visuals: PASS
- [x] Dimension 3 Color: PASS
- [x] Dimension 4 Typography: PASS
- [x] Dimension 5 Spacing: PASS
- [x] Dimension 6 Registry Safety: PASS

**Approval:** approved 2026-12-17 (gsd-ui-checker, 6/6 PASS na verificação depois da revisão 1). A revisão 2, feita depois da verificação, aplicou a emenda da autora ao D-16 (menu "⋯" com "Convidar" e "Encerrar sessão"; "Abrir Sessão {n+1}" com aviso na lista de sessões) e duas recomendações do checker (clique fora da lista de sessões; pílula escondida com a Conversa visível no fim). Depois disso, a autora decidiu que o clique fora só fecha a lista e é consumido, e pediu para conferir isso no UAT. A revisão 3 aplicou as decisões da autora depois da prévia visual (ver nota no topo), também depois da verificação: "Encerrar sessão" passa do acento para o destrutivo (o orçamento do acento diminui), `--feed-action` muda de valor com contraste de 8,69:1, e a pílula nova da aba "Sussurros" é neutra. Nenhuma dependência nova.
