---
id: SEED-001
status: dormant
planted: 2026-12-18
planted_during: Phase 2 (feed completo e segredos por assento), before planning
trigger_when: new milestone v2 (Mestre IA, AI-01..AI-05), or any discuss/research that touches AI in the app
scope: Large
---

# SEED-001: IA pelo MCP (usar o plano Claude de quem joga), assistente de regras e respostas citando o livro

## Why This Matters

A autora achou o Quest Portal (https://www.questportal.com/), um app de mesa virtual parecido com o RPGProject, que expõe um **servidor MCP remoto** (https://www.questportal.com/mcp). Com ele, a IA de quem joga (Claude, ChatGPT, Codex) lê e edita a campanha da pessoa. A ideia: o mestre IA do v2 (e outras ajudas de IA) rodaria no **cliente de IA da própria pessoa**, gastando o limite do plano dela (Pro/Max), em vez de cobrança por token na API. Isso conversa com a regra do projeto "IA paga pela chave de cada mestre, nunca pela autora" e com o jeito que a IA já mestra hoje no vault RPG-Obsidian (Claude Code lendo e escrevendo arquivos).

Duas features do Quest Portal que a autora quer pesquisar também (prints do site, 2026-12-18):
- **Game Master Assistant:** perguntar regra, mecânica e lore em linguagem simples, numa caixa de chat dentro da mesa ("Ask me anything..."), com resposta formatada (fórmula em negrito + exemplo) e 👍/👎.
- **Library Link:** conectar livros/PDFs para a resposta citar a fonte, com um botão que leva ao capítulo exato (ex.: "Melee Attacks").

## O que o Quest Portal faz (lido em 2026-12-18; conferir de novo na pesquisa)

- **MCP:** URL `https://mcp.questportal.com/mcp` (Streamable HTTP), login por OAuth 2.0 com PKCE (sem chave de API, nunca colar senha no chat), aprovação vale até 30 dias. Funciona com Claude (Pro/Max em Connectors; plugin do Claude Code), ChatGPT (conector com Developer Mode) e Codex. Diz que o conteúdo lido "é processado pelo seu provedor de IA", ou seja, o custo da IA fica no plano da pessoa.
- **O que o agente pode:** campanhas (listar, ler, criar, editar), sessões e resumos (ler recaps, presença, cenas e rolagens), personagens e fichas, notas (ler, buscar, criar, pastas), biblioteca (buscar livros/PDFs com link para a página exata), cenas e música (só dono), agenda (preview), ajuda do produto.
- **O que o agente NÃO pode:** apagar nada, convidar/remover membros, pagamento e assinatura, conta e senha.
- **Permissões:** "o mesmo acesso que você" (dono mexe em detalhes e cenas; jogador só nos próprios personagens). Core = só leitura pelo MCP; Pro = edição.
- **Assistente dentro do app:** é do plano Pro (US$ 9,99/mês ou US$ 89,99/ano) e gasta **créditos** (1.200 por mês, recarregáveis). Ou seja: a IA dentro do app deles é paga; a IA pelo MCP usa o plano de IA da pessoa.

## Hipótese a verificar na pesquisa (não é fato ainda)

- Um servidor MCP remoto no próprio Worker (Cloudflare tem suporte a MCP e a provedor OAuth) daria ferramentas como "ler o feed visível para o meu assento", "narrar", "pedir teste", "rolar em segredo". A IA rodaria no Claude do mestre, e todo número continuaria vindo do servidor (AI-02).
- O conector é **remoto, na nuvem**: nada precisa ficar aberto no PC do mestre (dá para usar pelo claude.ai na web ou no celular). Limite provável: a IA só age quando **alguém começa uma conversa** no Claude e pede; um servidor MCP não consegue acordar a IA sozinho. Então o mestre IA que responde aos jogadores no **assíncrono** sem ninguém pedir (AI-03) não sai só do MCP. Pesquisar se tarefas agendadas na nuvem do Claude (rotinas que rodam sozinhas no plano da pessoa) cobrem isso: rodar de hora em hora, ler as ações pendentes e responder. Comparar com a outra opção do v2 (chave guardada no servidor). Conferir os termos de uso dos planos (uso por conector é o uso previsto, mas verificar limites e automação).
- **Conclusão da autora (2026-12-18):** o MCP não resolve comandar a IA **de dentro do app**. Pelo MCP, quem conversa com a IA é o mestre, no Claude; o app só recebe o resultado. Para um botão ou uma mensagem no app disparar a IA, o app precisa chamar a IA ele mesmo, e isso é a **API** (paga por uso, com a chave de quem abre a mesa, como AI-01 já prevê). A pesquisa compara os caminhos: (1) API com a chave do mestre, IA dentro do app; (2) MCP, IA no Claude do mestre, gasto no plano dele; (3) os dois juntos (MCP para preparar e conduzir a sessão, API só para o mestre IA no assíncrono). Verificar também se os termos permitem um app de terceiros usar o login do plano do Claude (provavelmente não).
- **Direção da autora (2026-12-18), a confirmar na pesquisa:** usar **os dois**, no modelo do Quest Portal. O **MCP** cobre o que se faz conversando com o Claude, como na lista "What your agent can do" deles: campanhas, sessões e resumos (ler recaps, presença, cenas e rolagens), personagens e fichas, notas, biblioteca com link para a página do livro, cenas e música, agenda e ajuda do app. Todo o resto, a IA **dentro do app** (mestre IA ao vivo e no assíncrono, assistente na mesa), usa a **API**. A pesquisa decide em que momento entra cada um.
- O MCP precisa de login OAuth do nosso lado: as contas da Fase 3.1 são pré-requisito natural.
- O filtro `visibleTo` (Fase 2) tem que valer também para as ferramentas do MCP: a IA de um jogador nunca lê sussurro alheio.
- Library Link: direito autoral dos livros (só material que a pessoa possui ou SRD livre), como guardar/indexar PDFs no plano grátis, e se a citação funciona com o sistema Ordem Paranormal.

## When to Surface

**Trigger:** ao abrir o milestone v2 (Mestre IA), ou antes, se algum discuss/research de fase tocar IA. Pesquisa pedida pela autora via GSD (`/gsd-plan-phase --research-phase` ou `/gsd-spike` quando chegar a hora).

## Scope Estimate

**Large**: provavelmente define a arquitetura de IA inteira do v2.

## Breadcrumbs

- `.planning/REQUIREMENTS.md` §v2 "Mestre IA": AI-01..AI-05 (AI-05 já cita MCP para modelos de ficha)
- `.claude/CLAUDE.md` §"v2 AI GM: what this stack must allow" (opções (a) chave no aparelho do mestre e (b) chave no servidor)
- `.planning/phases/02-feed-completo-e-segredos-por-assento/02-CONTEXT.md` D-19 (comandos de mestre chamáveis por um assento sem interface), D-25 (`visibleTo`)
- `.planning/phases/03.1-contas-de-usuario/` (OAuth e contas)
- Quadro `Tasks/RPGProject tasks.md` do vault Work, coluna Someday ("v2 — Mestre IA")

## Notes

Capturado a pedido da autora em 2026-12-18, a partir do site do Quest Portal e de dois prints dela. Inspiração de funcionalidade, não cópia: o RPGProject não reproduz o visual nem os textos do Quest Portal.
