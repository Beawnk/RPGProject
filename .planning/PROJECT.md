# RPGProject

## What This Is

Uma mesa virtual de RPG em app desktop (Tauri), para jogar com amigos ao vivo e de forma assíncrona. Quem mestra no v1 é uma pessoa; no v2, uma IA também pode mestrar, com a chave de API de quem abre a mesa. É a evolução do vault RPG-Obsidian (onde uma IA já mestra campanhas pelo Claude Code) para um programa de verdade, de uso pessoal entre amigos e como peça de portfólio.

## Core Value

Um grupo de amigos, a maioria iniciante em RPG, consegue jogar uma campanha inteira no app (ao vivo e no assíncrono) com narração, dados que ninguém forja e fichas do sistema, sem precisar entender notação de dados nem regras de cor.

## Requirements

### Validated

- ✓ App desktop instalável (Tauri) com frontend React, pronto para virar mobile depois — Phase 1 (instalador NSIS do CI, testado na máquina da autora)
- ✓ Mesa online em tempo real: mestre e jogadores na mesma sessão, cada um no seu computador — Phase 1 (testado com um amigo em 2026-12-17)
- ✓ Convite para entrar na mesa simples (link/código), sem cadastro complicado — Phase 1 (o amigo entrou sozinho pelo link)
- ✓ Versão web do mesmo app como plano B para quem não conseguir instalar — Phase 1 (servida pelo próprio Worker, mesma origem da API)
- ✓ Feed da sessão com narração do mestre e ações dos jogadores, sussurros, Conversa fora da personagem, edição e sessões — Phase 2 (testado com um amigo em dois computadores, 2026-12-27)

### Active

- [ ] Mesa assíncrona: cada um joga quando pode, a mesa guarda o estado e avisa quem tem coisa nova
- [ ] Dados confiáveis: rolagem feita pelo servidor, resultado visível para todos, sem como forjar ou repetir
- [ ] Rolar clicando na ficha (atributo, perícia, ataque), sem precisar saber notação; notação livre continua disponível
- [ ] Rolagem oculta do mestre (só o mestre vê), revelável depois
- [ ] Modelos de ficha por sistema: cada sistema define o formato da ficha (atributos, barras como vida/sanidade, perícias, inventário)
- [ ] Editor de modelo de ficha dentro do app, sem IA (a ajuda da IA vem no v2)
- [ ] Ficha de personagem criada a partir do modelo, com criação guiada para iniciante
- [ ] Explicação na hora dos termos do sistema (passar o mouse em "DT", "Sanidade" etc. mostra o que significa)
- [ ] Diário da sessão: resumo oficial escrito pelo mestre + resumo complementar de cada jogador
- [ ] Caderno de pistas pessoal (privado de cada jogador) + quadro de pistas compartilhado do grupo
- [ ] Conta obrigatória (e-mail e senha, ou Discord, ou Google), a mesma em vários aparelhos — Phase 3.1
- [ ] Papéis na mesa (mestre / jogador) com informação que só o mestre vê, modelados de forma que um mestre IA possa ocupar o papel no v2
- [ ] Visual acolhedor, com cara de jogo e não de planilha, sem esconder controles necessários
- [ ] Aviso de novidade no assíncrono pelo Discord (webhook por mesa) com o app fechado

### Out of Scope

- Mestre IA no v1 — vai para o v2; o v1 só garante que a arquitetura receba a IA (papel de mestre, segredos, dados no servidor)
- IA ajudando a criar modelo de ficha (via MCP) — v2, junto com o mestre IA
- App mobile — depois do desktop; o frontend nasce compatível
- Migrar a campanha Sala Escura (saga Marcados) — ela continua no vault, jogada pelo Claude Code; o app é testado com uma campanha nova
- Importar o vault Obsidian para o app — não é necessário para o v1; pode virar recurso depois (o Tauri lê pasta local)
- Supabase — decisão da autora: limites do plano grátis, RLS/políticas difíceis de depurar e vontade de aprender outra stack
- Publicação em loja de apps, assinatura de código paga, monetização — uso entre amigos e portfólio
- Chave de IA paga pela autora para todos — no v2 cada mestre usa a própria chave

## Context

- **Origem:** o vault `S:\Documentos\Anotações\Obsidian\RPG` (repo `Beawnk/RPG-Obsidian`) é um mestre de RPG feito de Markdown: regras (`AGENTS.md`), ofício de mestrar (`Mestre/Guia do mestre.md` e `Mestre/references/`), resumos de sistema com esqueleto comum (`Sistemas/_modelo.md`), templates de nota, e segredos isolados numa pasta por saga. Foram 8 sessões da campanha Sala Escura (Ordem Paranormal) e ~390 commits desde 2026-11-06. A versão limpa é `RPG-base` (`Beawnk/RPG-base`, público).
- **Os mods do vault são protótipos de recursos do app** (hooks do Claude Code): `dados` (nenhum número fora do rolador, rolagem mostrada, sem rolar duas vezes), `guarda-dos-segredos` (quem joga não vê o lado do mestre), `painel-da-cena` (cena, fichas com barras, retratos), `relogio-do-mestre` e `revisor` (disciplina do mestre). O que eles impõem por hook o app pode impor por arquitetura.
- **Conceitos do vault que valem para a mesa:** cena atual (onde, quando, quem, perigos), diário da sessão, linhas abertas, investigação/pistas, "lado do mestre" de cada NPC, comandos de quem joga (OOC, fim de sessão).
- **Público:** amigos, quase todos iniciantes em RPG; só um já mestrou. Grupos variam de solo até ~6 jogadores. Por isso o app precisa ser fácil de entender e convidativo.
- **O motor de IA hoje** é o Claude Code na assinatura da autora. Um app próprio não pode usar essa assinatura: no v2 a IA vem por API, com a chave de quem mestra, e o custo por token e o tamanho do contexto (as sessões do vault passam de 100 mil tokens) entram na arquitetura.
- **Autora:** dev front-end (Vue 3/Nuxt, Pinia, Vite, Vitest), aprendendo Rust com Tauri no VolumeApp. O projeto é também portfólio.

## Constraints

- **Plataforma**: app desktop em Tauri desde o v1, frontend React (Redux Toolkit para estado) como SPA (sem depender de SSR), para o mesmo frontend servir ao mobile depois — decisão da autora, que quer cara de app, Rust e React no portfólio (React substituiu Vue em 2026-12-15)
- **Linguagem**: TypeScript em todo o projeto (cliente, servidor e `core`); estilo com Tailwind CSS e tokens como variáveis CSS; código em inglês, texto visível em pt-BR — decisão da autora em 2026-12-15 (antes: JavaScript e SCSS), pelo portfólio e mercado de React
- **Banco/servidor**: Cloudflare Workers + Durable Objects (SQLite, um objeto por campanha), no plano grátis — o assíncrono exige um servidor sempre no ar; era a única opção grátis que nunca dorme, guarda dados de forma permanente e roda a lógica dos dados no servidor. O servidor é TypeScript; regras ficam num pacote puro compartilhado (`core`) para não prender o jogo à Cloudflare
- **Distribuição**: amigos instalam um executável sem assinatura paga; avisos do SmartScreen/antivírus (Kaspersky) precisam ser previstos, assim como atualização do app
- **IA (v2)**: chave de API de cada mestre, nunca embutida no app nem paga pela autora
- **Dependências**: toda dependência nova é aprovada pela autora antes de instalar
- **Textos do app**: antes de escolher um texto que fala com o usuário (erro, aviso, botão, dica), pesquisar como outros apps dizem a mesma coisa em pt-BR e anotar de onde veio; soar natural, dizer só o que a pessoa ainda não está vendo, nada de "Não deu" para erro — pedido da autora em 2026-12-27, depois de vários textos estranhos

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Tauri desde o v1 (não web primeiro) | Autora quer app instalável e prática de Rust; frontend nasce SPA para não fechar a porta do mobile | ✓ Good — instalador NSIS sem aviso na máquina da autora; Kaspersky pôs o exe em "grupo restrito" até virar confiável (guia na Fase 3) |
| Mesa humana primeiro, mestre IA no v2 | Valida a mesa (o que os amigos usam) antes da parte cara e difícil; a arquitetura já prevê o papel de mestre | — Pending |
| Banco próprio, não o vault Markdown | Multiplayer e assíncrono pedem servidor; a Sala Escura segue no vault pelo Claude Code | — Pending |
| Sem Supabase | Limites do plano grátis, RLS chato de depurar, vontade de aprender outra stack | ✓ Good — autorização é código testado (51 ameaças fechadas na Fase 1) |
| Conta obrigatória com e-mail e senha, Discord e Google (Phase 3.1, depois da Fase 3) | A autora não quer a identidade presa ao aparelho e quer vários aparelhos por pessoa; decidiu sabendo que isso substitui o ACCS-03 (entrar só com nome) e põe um cadastro na frente do iniciante. Fica depois da Fase 3 porque o login social precisa do deep link (2026-12-17) | — Pending |
| Dados até a v1 são de teste | Nenhuma mesa, mensagem ou identidade atual é jogo de verdade; podem ser zerados sem migrar (autora, 2026-12-17) | — Pending |
| Modelos de ficha por sistema, com editor no app | Flexível para qualquer sistema; espelha os resumos de `Sistemas/` do vault | — Pending |
| Online e assíncrono no v1 | Os dois são como o grupo vai jogar; v1 só está pronto quando os dois rodam na mesma campanha | — Pending |
| Diário: resumo do mestre + complementar de cada jogador; pistas pessoais + do grupo | Escolha da autora; o diário é central no vault de hoje | — Pending |
| Dados rolados no servidor | Mesmo princípio do mod `dados`: ninguém forja nem repete rolagem | — Pending (Fase 3) |
| Backend: Cloudflare Workers + Durable Objects | Grátis e nunca dorme; permissões como função JS testável (resolve a dor do RLS); outras grátis (Convex, Firebase Spark, Oracle Free, Render) falham em lock-in, dado no servidor, VM recolhida ou sono | ✓ Good — roda no plano grátis, `ratelimits` aceitos; quedas vistas em 2026-12-17 eram da rota do provedor da autora até a Cloudflare |
| Aviso do assíncrono com app fechado: webhook do Discord por mesa | O grupo já usa Discord; servidor manda resumo agrupado, nunca conteúdo do mestre | — Pending |
| Versão web como plano B | Mesmo frontend no Cloudflare Pages para quem não conseguir instalar (Smart App Control, antivírus) | ✓ Good — mudou de Cloudflare Pages para assets estáticos do próprio Worker (mesma origem, sem CORS); o amigo jogou por ela |
| TypeScript + Tailwind (não JavaScript + SCSS) | A autora decidiu na Fase 1, depois de comparar: TS é o padrão em vaga de React e checa o contrato cliente/servidor/core; Tailwind pelo mercado de React, com tokens em variáveis CSS para o tema por campanha (2026-12-15) | ✓ Good — contrato cliente/servidor/core checado na compilação; 404 testes na Fase 1 |
| Frontend React + Redux Toolkit (não Vue + Pinia) | Vue tinha entrado no init sem comparação; a autora escolheu React por portfólio/vagas e plano de estudos, e Redux Toolkit pelo DevTools com log de eventos e pela estrutura que obriga o store fino (Fase 1, 2026-12-15) | ✓ Good — Fase 1 entregue nessa stack |
| Caderno privado de pistas: o mestre só vê se o jogador compartilhar | Privacidade por padrão; o que for compartilhado vira contexto da IA no v2 | — Pending |
| Presença tolera aba escondida: alarme de 150 s (antes 60 s) | O Chrome limita timers de aba escondida a ~1/min e o ping de 25 s atrasava; o custo aceito é notebook que dorme aparecer online por até 2,5 min (Fase 1, 2026-12-17) | ✓ Good |
| Reconexão tolerante: só reconecta após 2 pongs perdidos, aviso com 3 s de carência | Em rede instável o app reconectava demais e piscava "reconectando"; o envio continua por HTTP idempotente durante a carência (Fase 1, 2026-12-17) | — Observar no próximo teste |
| Visual padrão: Estrelas + Vela, com enfeites animados ligados por padrão e opção de desligar | A autora comparou formatos e paletas no sketch 001 e escolheu a versão com lua, estrelas, serra e lampião; quem se distrair desliga e fica com o tema normal (2026-12-25). Os outros temas ficam no SEED-004, para a Fase 5 | — Pending (Fase 2.2) |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-17 after Phase 2 discussion (accounts phase 3.1 inserted)*
