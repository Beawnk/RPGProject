---
phase: 2
slug: feed-completo-e-segredos-por-assento
status: draft
shadcn_initialized: true
preset: none (components.json style "new-york", baseColor "neutral", cssVariables, ícones lucide; componentes copiados com `shadcn view` e `cn` do pacote `cn`)
created: 2026-12-17
---

# Phase 2 — UI Design Contract

> Contrato visual e de interação da Fase 2 (Feed completo e segredos por assento). Gerado pelo gsd-ui-researcher, verificado pelo gsd-ui-checker.
> **Base:** `01-UI-SPEC.md` (aprovado em 2026-12-15) continua valendo inteiro: tokens, escala de espaçamento, tipografia, regras gerais, anatomia do feed, compositor, estados de conexão e copy. Este contrato **estende** a base e só repete um valor quando a fase o muda (e diz o que mudou).
> Fonte das decisões: `02-CONTEXT.md` (D-xx), código atual em `apps/desktop/src` (React 19 + TypeScript + Tailwind 4 + shadcn/Radix + lucide-react, tokens em `index.css`, copy em `strings.ts`) e pesquisa de apps comparáveis (seção "Research Sources").
> Itens marcados **proposta do pesquisador — confirmar com a autora** são escolhas de gosto que o CONTEXT deixou para o UI-SPEC (D-06, D-10, D-13 e itens de "Claude's Discretion"). O planner os trata como contrato até a autora trocar algum.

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
| sm | 8px | `2` | Gap entre mensagens da Conversa; padding do contorno de sussurro; gap dos botões da barra do capítulo e da edição |
| md | 16px | `4` | Padding da coluna da Conversa, do compositor e dos cartões; gap entre mensagens do feed da história |
| lg | 24px | `6` | Padding dos diálogos novos (versões, abrir sessão, título, recuperação) |
| xl | 32px | `8` | Separação entre blocos de página (sem uso novo) |
| 2xl | 48px | `12` | Respiro vertical dos estados vazios do capítulo e da Conversa |
| 3xl | 64px | `16` | Sem uso novo |

Exceptions: **uma**. O botão de ícone "Editar mensagem" mede 32px (`size-8`) com ponteiro fino (`pointer: fine`) e 44px (`size-11`) com ponteiro de toque (`pointer: coarse`), para não pesar no cabeçalho de cada mensagem própria no desktop. Todo o resto segue o alvo mínimo de 44px da Fase 1.

**Dimensões fixas de layout** (novas ou alteradas; todas múltiplas de 4):

| Elemento | Medida | Mudança |
|----------|--------|---------|
| Coluna da mesa (Conversa + Participantes), >= 1024px | 320px, à direita | **Muda**: era a barra de participantes de 280px. Os 40px a mais dão leitura de chat à Conversa |
| `Sheet` da coluna da mesa, < 1024px | 320px, `max-w-full` | Muda junto (era 280px) |
| Barra do capítulo (topo da coluna do feed) | altura 48px | Nova |
| Abas da coluna da mesa | altura 48px (alinhada com a barra do capítulo) | Nova |
| Popover "Para:" | largura 288px, lista com altura máx. 320px e rolagem própria | Novo |
| Menu de sessões | largura 320px, altura máx. 320px com rolagem própria | Novo |
| Diálogo "Versões da mensagem" | largura máx. 560px; área das versões com altura máx. `70vh` e rolagem própria | Novo |
| Diálogos "Abrir sessão", "Título da sessão", "Código de recuperação" | largura máx. 480px (igual ao D1) | Novos |
| Textarea da Conversa | cresce de 1 até 6 linhas (20px por linha), depois rola | Nova |
| Textarea de edição | cresce de 1 até 12 linhas (24px por linha), como o compositor | Nova |
| Contador de não lidas | altura 20px, largura mínima 20px, `rounded-full`, padding horizontal 4px | Novo |
| Contorno de sussurro | borda tracejada de 1px | Novo |

---

## Typography

Sem mudança: os mesmos 4 tamanhos e 2 pesos da Fase 1.

| Role | Size | Weight | Line Height | Tailwind | Uso novo nesta fase |
|------|------|--------|-------------|----------|---------------------|
| Body | 16px | 400 | 1.5 (24px) | `text-base` | Texto das mensagens da história (inalterado), textarea de edição, texto das versões no diálogo de versões |
| Label | 14px | 400 / 600 | 1.43 (20px) | `text-sm` | **Texto das mensagens da Conversa** (400, é o que a deixa mais discreta), nome do autor na Conversa (600), abas, barra do capítulo, linha de sussurro, marca "editada", contador de não lidas (600), itens do menu de sessões |
| Heading | 20px | 600 | 1.4 (28px) | `text-xl` | Títulos dos diálogos novos, título dos estados vazios do capítulo e da Conversa |
| Display | 24px | 600 | 1.33 (32px) | `text-2xl` | Código de recuperação em destaque (`font-mono`, `tracking-widest`), como o código do convite |

Pesos: 400 e 600. Itálico: continua só no texto de `action`.

---

## Color

Paleta da Fase 1 sem mudança de valor. Um token novo, neutro.

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | `#121212` (`--background`) | Fundo do app e do feed do capítulo |
| Secondary (30%) | `#1C1C1C` (`--card`, `--popover`, `--sidebar`) e `#262626` (`--secondary`, `--muted`, `--accent` do shadcn) | Cabeçalho, barra do capítulo, coluna da mesa (Conversa e Participantes), compositores, diálogos, popover "Para:", menu de sessões; `#262626` no botão "Para:" em modo sussurro, no badge de status da sessão e no bloco do código de recuperação |
| Accent (10%) | `#B7DABB` (`--primary`, `--ring`), texto sobre ele `#121212` | Somente os elementos listados abaixo |
| Destructive | `#F2555A` (`--destructive`) e `#B4232A` (`--destructive-strong`) | Erros e a ação "Cancelar código" de recuperação (além do "Revogar convite" da Fase 1) |

**Token novo:**

| Token | Valor | Observação |
|-------|-------|------------|
| `--whisper-border` (`--color-whisper-border`) | `#6B6B6B` | Contorno tracejado de mensagem sussurrada e da caixa de texto em modo sussurro. Neutro de propósito: o sussurro é um **destino**, não um tipo (D-03), então não pode competir com o dourado, o lilás e o azul que já dizem o tipo. Contraste de elemento gráfico: 3,5:1 sobre `--background` e 3,2:1 sobre `--card` (mínimo 3:1) |

O sussurro nunca é dito só pela borda: vem sempre com o ícone `Lock` e a linha escrita "Sussurro para…".

**Accent reserved for** (lista completa; extende a da Fase 1):
1. Botão primário de cada tela ou diálogo. Fase 1: "Entrar na mesa", "Criar mesa", "Enviar" (história), "Gerar convite", "Salvar nome", "Gerar código novo" (confirmação), "Tentar de novo" (erro ao abrir a mesa), cartão "Entrar com código". **Fase 2:** "Abrir Sessão {n}" (estado vazio da mesa nova, aviso do compositor e botão de confirmação do diálogo "Abrir a Sessão {n}"), "Encerrar sessão" (só o botão de confirmação do AlertDialog; o da barra é `outline`), "Salvar" (edição de mensagem), "Salvar título", "Gerar código" (recuperação) e "Recuperar meu lugar" (S2 com código de recuperação).
2. Anel de foco (`--ring`).
3. Estado selecionado do seletor Ação/Fala.
4. Botão flutuante "Novas mensagens" (no feed do capítulo e na Conversa).
5. **Novo:** contador de não lidas da Conversa (na aba "Conversa" e no botão "Conversa" do cabeçalho), fundo `--primary`, texto `--primary-foreground`, Label 600.

Não usar o acento em: botão "Para:" (nem em modo sussurro), contorno de sussurro, aba selecionada (usa `--foreground`), badge de status da sessão, botão "Enviar" da Conversa (é `secondary`: na tela já existe o "Enviar" da história como ação principal), marca "editada", botão de editar.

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
| Google Docs / Notion, seletor de versão ou página | Um menu suspenso com a lista, a atual marcada | Seletor de sessão num menu na barra do capítulo (D-13) |

### O que muda no mapa de telas

| Tela | Mudança |
|------|---------|
| S2 Entrar numa mesa | Aceita também o **código de recuperação** (D-21): prévia e botão próprios |
| S4 Minhas mesas | Aviso quando o lugar de uma mesa foi para outro aparelho |
| S5 Mesa | Barra do capítulo, feed por capítulo, coluna da mesa com abas Conversa/Participantes, "Para:" nos dois compositores, edição e versões |
| D1 Convidar | Sem mudança |
| **D3 Código de recuperação** (novo) | Sobre S5, só o mestre, aberto pela linha de um jogador em Participantes |
| **D4 Abrir a Sessão {n}** (novo) | Sobre S5, só o mestre |
| **D5 Título da sessão** (novo) | Sobre S5, só o mestre |
| **D6 Versões da mensagem** (novo) | Sobre S5, todos que receberam a mensagem |

### S5 Mesa — layout novo

**Proposta do pesquisador — confirmar com a autora (D-06):** a Conversa mora na coluna da direita, que vira uma coluna com duas abas, **"Conversa"** (padrão) e **"Participantes"**. Motivo: dá para ler a história e a conversa ao mesmo tempo (o que a mesa ao vivo pede), não exige janela larga (a 1024px sobram ~700px para a história) e reaproveita a barra e o `Sheet` que já existem. O custo é não ver a lista de participantes e a Conversa juntas; a contagem de online fica visível no rótulo da aba.

**>= 1024px:**
```
┌───────────────────────────────────────────────────────────────────────────┐
│ [← Minhas mesas]   A Sala Escura                          [Convidar]*     │ 56px, bg-card
├───────────────────────────────────────────────────────────────────────────┤
│ (faixa de conexão, só quando há problema)                                 │
├─────────────────────────────────────────────────┬─────────────────────────┤
│ [📖 Sessão 3: O porão  aberta ▾] [✎]*  [Encerrar sessão]* │ [Conversa ③][Participantes · 3] │ 48px
├─────────────────────────────────────────────────┼─────────────────────────┤
│        feed do capítulo (máx. 720px)            │  Conversa da mesa       │
│                                                 │  (lista, rola sozinha)  │
│                                                 │                         │
├─────────────────────────────────────────────────┼─────────────────────────┤
│        compositor da história (máx. 720px)      │  compositor da Conversa │
└─────────────────────────────────────────────────┴─────────────────────────┘
  coluna do feed (flex-1)                            coluna da mesa 320px, bg-sidebar
* só o mestre vê
```

**< 1024px:** a coluna da mesa some. No cabeçalho ficam dois botões `outline`: **"Conversa"** (ícone `MessagesSquare`, com o contador de não lidas) e **"Participantes"** (ícone `Users`, com "{n} online", como na Fase 1). Os dois abrem o mesmo `Sheet` pela direita (320px), já na aba correspondente. Abaixo de 640px, só ícone + `aria-label` + Tooltip, e o contador continua visível sobre o ícone ("Conversa, 3 mensagens novas" no `aria-label`).

**Ordem de tabulação:** cabeçalho → barra do capítulo → feed → compositor da história → abas → Conversa → compositor da Conversa.

### Coluna da mesa: abas

- `Tabs` (shadcn) com `TabsList` de 48px, `border-b`, dois gatilhos de largura igual, Label 600.
- Aba selecionada: texto `--foreground` e filete inferior de 2px `--foreground`. Não selecionada: `--muted-foreground`, hover `--foreground`. (Sem acento.)
- Rótulos: "Conversa" + contador de não lidas (quando > 0); "Participantes · {n}" com o número de online.
- Aba padrão ao abrir a mesa: "Conversa". O app lembra a última aba por mesa enquanto está aberto (como o tipo Ação/Fala).
- O conteúdo de "Participantes" é a lista da Fase 1 sem mudança, mais o botão de opções do mestre em cada jogador (ver D3).

### Conversa (OOC, D-05, D-07, D-08)

Chat único da mesa, fora dos capítulos, aceito com ou sem sessão aberta. Visual mais discreto que a história.

- Lista com rolagem própria, `role="log"`, `aria-live="polite"`, `aria-label="Conversa da mesa"`, padding `md`, gap `sm` entre mensagens.
- **Mensagem da Conversa:** sem avatar, sem rótulo de tipo, sem balão.
  - Cabeçalho (Label, gap `xs`): nome (600, `--foreground`, `wrap-anywhere`) · horário (400, `--muted-foreground`, mesmo `MessageTime` da Fase 1) · marca "editada" se houver · botão de editar se for minha.
  - Corpo: Label 14/20, peso 400, `--foreground`, `whitespace-pre-wrap`, `wrap-anywhere`.
- **Linhas do sistema da mesa vivem aqui** (proposta do pesquisador — confirmar com a autora; item de "Claude's Discretion"): "{nome} criou a mesa.", "{nome} entrou na mesa.", "{nome} voltou à mesa em outro aparelho." (recuperação). Mesmo visual da linha de sistema da Fase 1 (centralizada, Label, `--muted-foreground`, ícones `Sparkles`, `LogIn`, `MonitorSmartphone`). Motivo: entrar na mesa é um fato da mesa, não da história, e assim funciona sem sessão aberta.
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
- Aparece na aba "Conversa" e no botão "Conversa" do cabeçalho (< 1024px): pílula de acento, "1" a "9", depois "9+". `aria-label` da aba: "Conversa, {n} mensagens novas" ("1 mensagem nova").
- **Vira lida** quando as três coisas são verdade: a lista da Conversa está na tela (aba ativa e, abaixo de 1024px, o `Sheet` aberto), a janela está visível e em foco, e a lista está a até 80px do fim. O cliente envia o cursor ao servidor sem pressa (agrupado), e a pílula some na hora na tela.
- Sem divisória "não lidas" nesta fase (Fase 7).

### Barra do capítulo e feed por capítulo (D-13 a D-17)

**Proposta do pesquisador — confirmar com a autora (D-13):** cada sessão é um chat separado; a escolha de qual ler fica num menu suspenso numa barra fina no topo da coluna do feed. As ações do mestre que mudam a sessão aparecem só onde ele está olhando (ver abaixo), uma vez cada.

**Barra do capítulo** (48px, `bg-card`, `border-b`, padding horizontal `md`, gap `sm`, ocupa a largura da coluna do feed; conteúdo alinhado à coluna de 720px):
- **Seletor de sessão** (`DropdownMenu`, gatilho `ghost`): ícone `BookOpen` + nome da sessão (Label 600, uma linha com reticências, nome completo no `title`) + badge `secondary` de status ("aberta" / "encerrada", Label 400) + `ChevronDown`. `aria-label`: "Escolher sessão. Você está lendo: {nome}, {status}".
- **Só o mestre:** botão de ícone `Pencil` (`ghost`, 44px, Tooltip e `aria-label` "Trocar título da sessão"), ao lado do seletor; abre D5. Vale para sessão aberta ou encerrada (proposta do pesquisador: o título é só um rótulo, trocar não muda nenhum evento).
- **Só o mestre, lendo a sessão aberta:** à direita, botão `outline` "Encerrar sessão" (ícone `BookCheck`). Pede confirmação (ver Copywriting).
- **Qualquer pessoa lendo uma sessão que não é a aberta, com outra sessão aberta:** à direita, botão `outline` "Ir para a sessão atual" (ícone `ArrowRight`).
- Abaixo de 640px: botões da direita só com ícone + `aria-label` + Tooltip; o badge de status some (o status continua no `aria-label` e no menu).
- **Mesa sem nenhuma sessão:** o seletor vira o texto "Nenhuma sessão ainda" (Label, `--muted-foreground`), sem menu.

**Menu de sessões** (320px, altura máx. 320px, rola): itens da mais nova para a mais antiga, como `DropdownMenuRadioItem` (a que está sendo lida fica marcada):
- Linha 1: "Sessão 3: O porão" (Label 600, até 2 linhas).
- Linha 2 (Label 400, `--muted-foreground`): aberta → "aberta desde 12 de dezembro"; encerrada no mesmo dia → "14 de dezembro"; encerrada em outro dia → "12 a 14 de dezembro". Datas com `Intl.DateTimeFormat('pt-BR')`, ano só quando não é o corrente.

**Qual sessão aparece:**
- Ao abrir a mesa: a sessão aberta; sem sessão aberta, a última encerrada (D-13); sem nenhuma, o estado vazio da mesa nova.
- Trocar no menu carrega a sessão escolhida (Skeleton da Fase 1 no lugar do feed enquanto carrega).
- **Ao vivo, o mestre abre uma sessão nova:** quem estava lendo a sessão que era a atual (ou a última encerrada) passa sozinho para a nova; quem estava lendo uma sessão mais antiga continua nela e passa a ver "Ir para a sessão atual".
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
| Última sessão encerrada, nenhuma aberta | Jogador | "A Sessão {n} foi encerrada. A história continua quando o mestre abrir a próxima. Enquanto isso, use a Conversa." | nenhum |
| Lendo uma sessão antiga, outra está aberta | Todos | "Você está lendo a Sessão {n}, já encerrada." | "Ir para a Sessão {m}" (`outline`) |
| Lendo uma sessão antiga, nenhuma aberta | Todos | Igual à linha "última sessão encerrada" do papel | Mestre: os mesmos dois botões, só se a sessão lida for a última encerrada; senão nenhum |

"Reabrir" só aparece para a **última** sessão encerrada e só enquanto nenhuma outra foi aberta depois dela (D-16). Abrir a próxima sessão só aparece quando nenhuma está aberta: para abrir a próxima, o mestre encerra a atual primeiro (dois passos, nenhum irreversível escondido).

### Estados vazios do feed do capítulo

| Situação | Mestre | Jogador |
|----------|--------|---------|
| Mesa sem nenhuma sessão | Título "A mesa está pronta" · texto "Convide o grupo e abra a Sessão 1 quando quiser começar a história." · botões "Abrir Sessão 1" (primário, abre D4) e "Convidar jogadores" (`outline`, abre D1) | Título "A história ainda não começou" · texto "Quando o mestre abrir a Sessão 1, a história aparece aqui. Enquanto isso, dá para conversar com o grupo na Conversa." |
| Sessão aberta, sem mensagem ainda | Título "A Sessão {n} começou" · texto "Escreva a primeira narração quando quiser." | Título "A Sessão {n} começou" · texto "Quando o mestre narrar, a história aparece aqui. Você já pode escrever o que sua personagem faz." |
| Sessão encerrada sem mensagem | Linhas de início e fim + texto centralizado "Nenhuma mensagem nesta sessão." (Label, `--muted-foreground`) | Igual |

Visual dos estados vazios = o da Fase 1 (centralizado, respiro `2xl`, título Heading, texto Body `--muted-foreground`). Os estados vazios da Fase 1 ("Convide o grupo e escreva a primeira narração…" e "Quando o mestre narrar…") são substituídos por estes.

### D4 Abrir a Sessão {n}

`Dialog`, 480px, padding `lg`.
- Título: "Abrir a Sessão {n}".
- Campo "Título da sessão (opcional)", `Input`, máx. 60 caracteres, placeholder "Ex.: O porão". Texto auxiliar: "Aparece como “Sessão {n}: O porão”. Dá para trocar depois."
- Botões: "Cancelar" (`outline`) e "Abrir Sessão {n}" (primário; no envio "Abrindo…").
- Sucesso: fecha, o feed troca para a sessão nova (linha de início) e o foco vai para a caixa do compositor.
- Erro: "Não foi possível abrir a sessão. Tente de novo." dentro do diálogo, acima dos botões; o título digitado fica.

### D5 Título da sessão

`Dialog`, 480px. Título "Título da Sessão {n}". Campo "Título" (máx. 60, preenchido com o atual), auxiliar "Deixe vazio para ficar só “Sessão {n}”." Botões "Cancelar" (`outline`) e "Salvar título" (primário; "Salvando…"). Erro: "Não foi possível salvar o título. Tente de novo."

### Para: (sussurro, D-01, D-02, D-03, D-07)

Mesmo controle nos dois compositores (história e Conversa). Sussurro é destino, não tipo: na história combina com Ação/Fala (jogador) e Narração (mestre); na Conversa, com a mensagem da Conversa.

**Botão "Para:"** (na linha acima da caixa, depois do seletor de tipo na história; sozinho na Conversa):
- Para todos: botão `outline`, ícone `Users`, "Para: Todos", `ChevronDown`.
- Sussurro: botão `secondary` (`#262626`), ícone `Lock`, "Para: Ana e Bia" (até 2 nomes; 3 ou mais vira "Para: 3 pessoas"), `ChevronDown`. Ao lado, botão de ícone `X` (`ghost`, 44px, `aria-label` e Tooltip "Voltar para Todos").
- `aria-label` do botão: "Para quem vai a mensagem: {Todos | Ana e Bia}".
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
- Linha acima da caixa (Label, `--muted-foreground`, ícone `Lock`):
  - Jogador para jogadores: "Sussurro: só Ana e Bia veem. O mestre também vê todos os sussurros." (D-01)
  - Jogador só para o mestre: "Sussurro: só o mestre vê."
  - Mestre: "Sussurro: só Ana e Bia veem."
- "Enviar" continua com o mesmo rótulo; o `aria-label` vira "Enviar sussurro".

**Destinatário que saiu** (assento inativo por recuperação, D-23): sai da seleção. Se a seleção ficar vazia, o botão vira "Para: escolha alguém" com borda `--destructive`, "Enviar" desliga e aparece abaixo da caixa: "{nome} não está mais na mesa. Escolha para quem vai o sussurro ou volte para Todos." **Nunca volta sozinho para Todos.**

**Mensagem sussurrada no feed e na Conversa:**
- Contorno: o contêiner inteiro da mensagem ganha borda tracejada de 1px `--whisper-border`, `rounded-lg`. Na narração, a borda vai no próprio bloco `bg-card` (padding da Fase 1). Na ação, na fala e na mensagem da Conversa, a linha inteira fica dentro do contorno com padding `sm`.
- Primeira linha dentro do contorno (Label 400, `--muted-foreground`, ícone `Lock` 16px), conforme quem lê:
  - Autor: "Sussurro para Ana e Bia"
  - Destinatário: "Sussurro para você" / "Sussurro para você e Bia"
  - Mestre que não é destinatário: "Sussurro para Ana · você vê porque mestra a mesa"
  - Nomes juntados com `Intl.ListFormat('pt-BR', { type: 'conjunction' })` ("Ana, Bia e Caio"), todos listados, quebrando linha se preciso.
- Na mesma linha, à direita, para quem **não** é o autor: botão de texto (`link`, Label) "Responder em sussurro" (ícone `Reply`). Ele põe no compositor de onde veio a mensagem (história ou Conversa) o destino "autor + outros destinatários, menos eu" e leva o foco à caixa.
- Texto para leitor de tela no começo do artigo: "Sussurro para {lista}." (a mesma frase da linha).
- O tipo continua dito pelo próprio layout da Fase 1 (narração dourada, ação lilás, fala azul): uma narração sussurrada é uma narração com contorno.

### Edição (D-09 a D-12)

**Quem e o quê:** o autor, nas próprias mensagens de texto (narração, ação, fala, Conversa), sem prazo, inclusive em sessão encerrada e em sussurro (proposta do pesquisador, confirmando a leitura do CONTEXT: "só leitura" quer dizer sem mensagem nova). Só o texto muda; tipo e destino ficam (D-12). Linhas de sistema não têm edição.

**Botão de editar:** só nas minhas mensagens, sempre visível (sem depender de hover, PLAT-05), no fim do cabeçalho da mensagem: botão `ghost` de ícone `Pencil`, `--muted-foreground` (hover `--foreground`), 32px no desktop / 44px no toque, `aria-label` "Editar mensagem" + Tooltip "Editar".

**Edição no lugar:**
- O texto da mensagem vira um `Textarea` do mesmo tamanho de fonte do texto original (Body 16/24 na história, Label 14/20 na Conversa), preenchido, com o cursor no fim, 1 a 12 linhas.
- Abaixo: à esquerda, "Enter salva · Esc cancela" (Label, `--muted-foreground`); à direita, "Cancelar" (`ghost`) e "Salvar" (primário; no envio "Salvando…" com `Loader2`). Botões 44px.
- Contador de 8.000 com as regras da Fase 1. "Salvar" desliga com texto igual ao atual, vazio, acima do limite ou sem conexão (depois da carência de 3 s).
- Texto vazio: abaixo da caixa, "A mensagem não pode ficar vazia. Para desistir, use Cancelar." (`--destructive`).
- Esc ou "Cancelar" descarta sem perguntar (a mensagem original continua lá).
- Falhou: o texto fica na caixa, aparece "Não foi possível salvar a edição. Seu texto continua aqui." + "Tentar de novo" (mesmo `clientCmdId`).
- Uma edição por vez: clicar em "Editar" em outra mensagem fecha a edição aberta se o texto dela não mudou; se mudou, o foco volta para a edição aberta.
- Salvou: a caixa some, o texto novo aparece no lugar, a marca "editada" aparece e o foco volta para o botão de editar daquela mensagem.

**Marca "editada"** (para todos que receberam a mensagem):
- No cabeçalho, depois do horário: "· editada" como botão de texto (Label 400, `--muted-foreground`, sublinhado no hover e no foco), Tooltip "Editada em {data}, {hora}", `aria-label` "Mensagem editada. Ver versões".
- Abre D6.

**Edição chegando ao vivo:** o texto troca no lugar, sem animação, sem mudar a posição da rolagem e sem "Novas mensagens". Se a pessoa estiver com D6 aberto daquela mensagem, a lista de versões se atualiza.

### D6 Versões da mensagem (D-10)

**Proposta do pesquisador — confirmar com a autora (D-10):** um `Dialog`, não um popover, porque uma versão pode ter até 8.000 caracteres e precisa de rolagem confortável.

- `Dialog`, 560px, padding `lg`. Título "Versões da mensagem". Descrição (Label, `--muted-foreground`): "Todo mundo que recebeu esta mensagem pode ver as versões anteriores."
- Lista da mais nova para a mais antiga, com `Separator` entre elas, área com altura máx. `70vh` e rolagem própria:
  - Cabeçalho de cada versão (Label 600): "Versão atual · {data}, {hora}" / "Versão de {data}, {hora}" / "Original · {data}, {hora}".
  - Texto no mesmo tamanho da mensagem (Body na história, Label na Conversa), `whitespace-pre-wrap`, `wrap-anywhere`, texto puro. Sem destacar diferenças (simples de ler; diferenças ficam para depois se a mesa pedir).
- Carregando (as versões vêm do servidor, filtradas por `visibleTo`): 3 Skeletons de linha no lugar da lista.
- Erro: "Não foi possível carregar as versões. Tente de novo." + botão `outline` "Tentar de novo".
- Rodapé: "Fechar" (`outline`). Esc fecha; o foco volta para a marca "editada".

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
- **Nome** (proposta do pesquisador — confirmar com a autora; item de "Claude's Discretion"): o campo "Seu nome" **não aparece** com código de recuperação.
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
- Sem virtualização nesta fase (ver UI Considerations).

### Reconexão e recuperação do que se perdeu (FEED-08, D-27)

O que a pessoa vê é o da Fase 1 ("Estados de conexão"), com dois ajustes:
- Depois de reconectar, o app recupera pelo `headSeq` tudo o que perdeu (mensagens, edições, sussurros para ela, mudanças de sessão, Conversa) e só então a faixa mostra "Conectado de novo." (quando a faixa chegou a aparecer). Nada de "X mensagens recuperadas".
- As mensagens recuperadas entram na ordem certa, sem duplicar. Se a pessoa estava a até 80px do fim, o feed segue; senão aparece "Novas mensagens". O contador de não lidas da Conversa se atualiza.
- Se, enquanto estava fora, o mestre abriu uma sessão nova, quem estava na sessão atual passa para a nova (mesma regra do "ao vivo").
- Se, enquanto estava fora, o lugar foi para outro aparelho: estado "Seu lugar foi para outro aparelho".

---

## Copywriting Contract

Tratamento da Fase 1: "você", frases curtas, sem jargão. A palavra "OOC" **não aparece** na interface: o painel se chama **"Conversa"** (proposta do pesquisador — confirmar com a autora; "OOC" é jargão que o iniciante não conhece). "Sussurro" fica, explicado pela linha "só Fulano vê". Capítulo aparece como "Sessão", como no vault.

| Element | Copy |
|---------|------|
| Primary CTA (fase) | "Abrir Sessão {n}" (mestre; o que destrava a história). Outros primários novos: "Encerrar sessão" (na confirmação), "Salvar" (edição), "Salvar título", "Gerar código" (recuperação), "Recuperar meu lugar" (S2) |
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
| Error state (encerrar ou reabrir sessão) | "Não foi possível mudar a sessão. Tente de novo." (abaixo da barra, Label `--destructive`, com "Tentar de novo") |
| Error state (título, D5) | "Não foi possível salvar o título. Tente de novo." |
| Error state (salvar edição) | "Não foi possível salvar a edição. Seu texto continua aqui." + "Tentar de novo" |
| Error state (edição vazia) | "A mensagem não pode ficar vazia. Para desistir, use Cancelar." |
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
| Confirmation (não destrutiva) | Encerrar sessão: título "Encerrar a Sessão {n}?" · texto "Ninguém escreve mais na história até você abrir a próxima sessão ou reabrir esta. A Conversa continua aberta." · botões "Continuar a sessão" (`outline`) / "Encerrar sessão" (primário). Reabrir não pede confirmação (é o caminho de volta). Editar e cancelar edição não pedem confirmação (a versão anterior fica guardada) |

**Demais strings da fase** (para o `strings.ts`; chaves em inglês, decididas pelo planner):

| Lugar | Copy |
|-------|------|
| Abas / cabeçalho | "Conversa" · "Participantes · {n}" · `aria-label` "Conversa, {n} mensagens novas" / "Conversa, 1 mensagem nova" · pílula "{n}" / "9+" |
| Conversa | `aria-label` da lista "Conversa da mesa" · placeholder "Escreva para a mesa…" · `aria-label` da caixa "Mensagem na Conversa" · botão `aria-label` "Enviar na Conversa", Tooltip "Enviar" · sistema "{nome} criou a mesa." / "{nome} entrou na mesa." / "{nome} voltou à mesa em outro aparelho." |
| Barra do capítulo | "Sessão {n}" · "Sessão {n}: {título}" · badges "aberta" / "encerrada" · "Nenhuma sessão ainda" · `aria-label` "Escolher sessão. Você está lendo: {nome}, {status}" · "Trocar título da sessão" · "Encerrar sessão" · "Ir para a sessão atual" |
| Menu de sessões | "aberta desde {data}" · "{data}" · "{dia} a {dia} de {mês}" (ou datas completas quando o mês muda: "30 de novembro a 2 de dezembro") |
| Linhas de sessão | "Sessão {n} começou · {data}, {hora}" · "Sessão {n} encerrada · {data}, {hora}" · "{mestre} reabriu a sessão · {data}, {hora}" |
| Aviso do compositor | as 5 frases da tabela "Compositor da história fora de uma sessão aberta" · "Abrir Sessão {n}" · "Reabrir Sessão {n}" · "Ir para a Sessão {n}" |
| D4 | "Abrir a Sessão {n}" · "Título da sessão (opcional)" · placeholder "Ex.: O porão" · "Aparece como “Sessão {n}: O porão”. Dá para trocar depois." · "Cancelar" · "Abrir Sessão {n}" · "Abrindo…" |
| D5 | "Título da Sessão {n}" · "Título" · "Deixe vazio para ficar só “Sessão {n}”." · "Cancelar" · "Salvar título" · "Salvando…" |
| Para: | "Para: Todos" · "Para: {nomes}" · "Para: {n} pessoas" · "Para: escolha alguém" · `aria-label` "Para quem vai a mensagem: {destino}" · "Voltar para Todos" · popover "Quem vê esta mensagem?" · "Todos" · "Só para:" · badge "Mestre" · "O mestre vê todos os sussurros da mesa." · desligado "Ainda não tem ninguém para receber um sussurro." |
| Compositor em sussurro | "Sussurro: só {nomes} veem. O mestre também vê todos os sussurros." · "Sussurro: só o mestre vê." · "Sussurro: só {nomes} veem." · `aria-label` "Enviar sussurro" (singular: "só Ana vê") |
| Mensagem sussurrada | "Sussurro para {nomes}" · "Sussurro para você" · "Sussurro para você e {nomes}" · "Sussurro para {nomes} · você vê porque mestra a mesa" · "Responder em sussurro" |
| Edição | `aria-label` "Editar mensagem", Tooltip "Editar" · "Enter salva · Esc cancela" · "Cancelar" · "Salvar" · "Salvando…" · marca "editada" · Tooltip "Editada em {data}, {hora}" · `aria-label` "Mensagem editada. Ver versões" |
| D6 | "Versões da mensagem" · "Todo mundo que recebeu esta mensagem pode ver as versões anteriores." · "Versão atual · {data}, {hora}" · "Versão de {data}, {hora}" · "Original · {data}, {hora}" · "Fechar" |
| D3 | "Opções de {nome}" · "Opções" · "Gerar código de recuperação" · "Código de recuperação de {nome}" · "Use quando {nome} trocar de computador ou perder o acesso. O código vale uma vez, por 24 horas, e só devolve o lugar de {nome} nesta mesa." · "No aparelho antigo, {nome} perde o lugar nesta mesa." · "Gerar código" · "Gerando…" · "Código" · "Copiar código" · "Copiar mensagem para {nome}" · "Copiado!" · "Vale até {data} às {hora}, uma vez só." · "Cancelar código" · confirmação "Cancelar o código de {nome}?" / "Manter código" / "Cancelar código" |
| Mensagem de recuperação copiada | `{nome}, abre o app (ou {link}) e usa o código {código} em "Entrar com código". Ele devolve seu lugar na mesa "{mesa}" e vale até {data} às {hora}.` |
| S2 | auxiliar "Recebeu um código de recuperação? Use este mesmo campo." · prévia "Este código devolve o lugar de **{nome}** na mesa **{mesa}**." · "Você volta a ser **{nome}**, com seu histórico. O lugar que você criou depois (**{nome novo}**) sai da lista de participantes." · "Você vai voltar como **{nome}**." · "Recuperar meu lugar" · "Recuperando…" |
| Paginação | leitor de tela "Carregando mensagens anteriores…" |

Plural: "1 mensagem nova" / "{n} mensagens novas"; "Para: 3 pessoas" (3 a 6). Listas de nomes com `Intl.ListFormat('pt-BR')`; datas e horas com `Intl.DateTimeFormat('pt-BR')`. Os códigos de erro novos do servidor (ex.: `recovery_expired`, `recovery_used`, `recovery_revoked`, `seat_moved`, `no_open_chapter`, `not_author`) entram no `errorText` com a copy acima; nenhum texto em inglês chega à tela.

---

## UI Considerations

Applicable state considerations resolved: 33 covered, 6 backstop, 1 unresolved

Superfícies sondadas: feed do capítulo, barra/menu de sessões, Conversa, compositor da história, compositor da Conversa, popover "Para:", mensagem sussurrada, edição no lugar, D3, D4, D5, D6, S2 com recuperação, S5 do aparelho antigo, cabeçalho e abas. Dispensadas, com motivo: `zero-one-many` e `partial` não se aplicam a D4, D5 e à edição (um registro só); `overflow` do título em D4/D5 se resume a 60 caracteres num `Input`; `populated` de D3 é um código só.

| Category | Element(s) | Status | Resolution / Reason |
|----------|------------|--------|---------------------|
| empty | Feed, mesa sem nenhuma sessão | ✅ covered | Mestre vê "A mesa está pronta" com "Abrir Sessão 1" e "Convidar jogadores"; jogador vê "A história ainda não começou" apontando para a Conversa; compositor mostra o aviso do papel |
| empty | Feed, sessão aberta sem mensagem | ✅ covered | Linha de início + "A Sessão {n} começou" com texto por papel; compositor liberado |
| empty | Feed, sessão encerrada sem mensagem | ✅ covered | Linhas de início e fim + "Nenhuma mensagem nesta sessão." |
| empty | Conversa | ✅ covered | Linha "{nome} criou a mesa." + título "Conversa da mesa" com a explicação do que vai ali |
| empty | Popover "Para:" sem outro participante | ✅ covered | Botão "Para:" desligado com o Tooltip "Ainda não tem ninguém para receber um sussurro." |
| empty | D3 sem código ativo | ✅ covered | Explicação, aviso do aparelho antigo e "Gerar código" |
| empty | Menu de sessões, mesa sem sessão | ✅ covered | O seletor vira o texto "Nenhuma sessão ainda", sem menu |
| loading | Abrir a mesa / trocar de sessão | ✅ covered | Skeleton do feed da Fase 1 (bloco de 96px + duas linhas de 56px) no lugar do feed |
| loading | Mensagens anteriores (feed e Conversa) | ✅ covered | 2 Skeletons de 56px no topo e texto oculto "Carregando mensagens anteriores…"; a leitura não pula |
| loading | D6 versões | ✅ covered | 3 Skeletons de linha no lugar da lista |
| loading | Prévia do código de recuperação (S2) | ✅ covered | Skeleton de 1 linha no lugar do cartão, como a prévia de convite |
| loading | Botões de envio novos | ✅ covered | Botão desligado com `Loader2` e gerúndio: "Abrindo…", "Salvando…", "Gerando…", "Recuperando…" |
| loading | Conversa e participantes ao abrir a mesa | ✅ covered | Conversa usa o Skeleton de 56px (2 linhas); Participantes, os 3 Skeletons de linha da Fase 1 |
| error | Carregar sessão | ✅ covered | "Não foi possível carregar esta sessão" + "Tentar de novo" no lugar do feed |
| error | Mensagens anteriores | ✅ covered | Linha no topo com "Tentar de novo"; o que já estava carregado continua |
| error | Envio na Conversa | ✅ covered | Texto fica na caixa, copy da Fase 1, "Tentar de novo" com o mesmo `clientCmdId` |
| error | Abrir, encerrar, reabrir sessão, título | ✅ covered | Copy própria dentro do diálogo (D4, D5) ou abaixo da barra; o estado anterior continua na tela |
| error | Salvar edição | ✅ covered | Texto fica na caixa, "Não foi possível salvar a edição…" + "Tentar de novo" |
| error | D6 versões | ✅ covered | "Não foi possível carregar as versões. Tente de novo." + "Tentar de novo" |
| error | Destinatário do sussurro saiu da mesa | ✅ covered | "Para: escolha alguém" com borda `--destructive`, "Enviar" desligado e a frase do nome; nunca vira Todos sozinho |
| error | Código de recuperação vencido, usado, cancelado, inexistente | ✅ covered | Copy própria no cartão de prévia, antes do envio |
| error | Gerar ou cancelar código (D3) | ✅ covered | "Não foi possível atualizar o código. Tente de novo." dentro do D3; cópia falhando usa o padrão do D1 |
| error | Aparelho antigo depois da recuperação | ✅ covered | S5 mostra "Seu lugar foi para outro aparelho" com "Voltar para minhas mesas"; na partida, S4 com aviso; sem faixa de conexão |
| populated | Feed do capítulo com os três tipos, sussurros e edições | ✅ covered | Anatomia da Fase 1 + contorno tracejado com linha "Sussurro para…" + marca "editada" no cabeçalho |
| populated | Conversa com mensagens, sussurros e linhas de sistema | ✅ covered | Linhas compactas Label 14/20 sem avatar; sussurro com o mesmo contorno; sistema centralizado |
| populated | D6 com várias versões | ✅ covered | Da mais nova à original, com cabeçalho e data, separadas por `Separator`, rolagem própria |
| partial | Formulário de S2 com código de recuperação | ✅ covered | O campo de nome não aparece; aparelho com nome mostra "Você vai voltar como…"; aparelho sem identidade usa o nome do assento |
| partial | Sessão encerrada e reaberta | ✅ covered | A linha de fim anterior fica, a linha "{mestre} reabriu a sessão" entra no ponto em que aconteceu |
| overflow | Feed de sessão longa / Conversa longa | ✅ covered | Paginação de 50 em 50 ao chegar a 200px do topo, com âncora de leitura |
| overflow | Menu de sessões com muitas sessões | ✅ covered | 320px de altura máxima com rolagem própria, mais nova no topo |
| overflow | Popover "Para:" | ✅ covered | No máximo 6 linhas de participante (mesa de 7 assentos); lista com altura máx. 320px e rolagem |
| zero-one-many | Contador de não lidas | ✅ covered | 0 = sem pílula; "1"…"9"; "9+"; `aria-label` "1 mensagem nova" / "{n} mensagens novas" |
| zero-one-many | Destinatários do sussurro | ✅ covered | Botão: 1 ou 2 nomes, 3+ vira "{n} pessoas"; linha da mensagem lista todos com `Intl.ListFormat` ("Ana", "Ana e Bia", "Ana, Bia e Caio") |
| long-text | Título de sessão de 60 caracteres | 🧪 backstop | Teste visual: na barra, uma linha com reticências e o nome completo no `title`; no menu, até 2 linhas; a 640px os botões da direita não saem da barra |
| long-text | Linha "Sussurro para…" com 6 nomes de 32 caracteres | 🧪 backstop | Teste visual: a linha quebra dentro do contorno, "Responder em sussurro" desce para a linha de baixo sem estourar a coluna de 720px nem a de 320px |
| long-text | Mensagem de 8.000 caracteres na Conversa (320px) e em D6 | 🧪 backstop | Teste visual: palavra/URL de 300 caracteres sem espaço não cria rolagem horizontal na coluna de 320px nem no diálogo de 560px |
| long-text | Edição de mensagem longa | 🧪 backstop | Teste de unidade: o contador da edição usa a mesma função do `core` que o servidor; colar 8.100 caracteres mostra "8.100 / 8.000 · 100 acima do limite" e desliga "Salvar" |
| populated | Edição chegando ao vivo | 🧪 backstop | Teste de componente: um `message.edited` de outra pessoa troca o texto no lugar, não muda `scrollTop` e não mostra "Novas mensagens" |
| populated | Recuperação depois de queda (FEED-08) | 🧪 backstop | Teste: com eventos perdidos durante a queda (mensagem, edição, sussurro, abertura de sessão), a tela fica igual à de quem não caiu, sem linha duplicada; "Conectado de novo." só depois de aplicar a recuperação |
| loading | Sessão com milhares de mensagens já carregadas | ⚠ unresolved | Sem virtualização nesta fase; o planner assume que, rolando para cima, ninguém passa de ~1.000 mensagens renderizadas numa sessão. Medir no teste de dois computadores e abrir virtualização como trabalho futuro se travar |

**Considerações abertas (tempo real, privacidade e acessibilidade):**
- Tempo real: sessão aberta/encerrada ao vivo, edição ao vivo, recuperação por `headSeq` e lugar movido estão descritos em "Barra do capítulo", "Edição" e "Reconexão".
- Privacidade na tela: a pré-visualização do sussurro só existe para quem o servidor mandou; a contagem de não lidas usa só o que chegou; a lista de destinatários nunca é inferida no cliente.
- Acessibilidade: tudo da Fase 1 (anel de foco de 2px, `Label` associado, `aria-describedby` nos erros, Radix prendendo o foco nos diálogos, contraste >= 4.5:1 em texto). Novos: abas com o padrão `tablist` do Radix (setas trocam de aba); popover "Para:" com `fieldset`/`legend` "Quem vê esta mensagem?"; menu de sessões com `menuitemradio`; sussurro e "editada" lidos por extenso pelo leitor de tela; a Conversa é um segundo `role="log"` com rótulo próprio; o contorno de sussurro não é a única pista (ícone + texto).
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

- [ ] Dimension 1 Copywriting: PASS
- [ ] Dimension 2 Visuals: PASS
- [ ] Dimension 3 Color: PASS
- [ ] Dimension 4 Typography: PASS
- [ ] Dimension 5 Spacing: PASS
- [ ] Dimension 6 Registry Safety: PASS

**Approval:** pending
