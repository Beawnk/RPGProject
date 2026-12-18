---
id: SEED-002
status: dormant
planted: 2026-12-18
planted_during: Phase 2 (feed completo e segredos por assento), before planning
trigger_when: discuss/UI phase of Phases 3, 6 and 7 (dados, ferramentas de mesa, async), and the next new milestone
scope: Medium
---

# SEED-002: Features e design do Quest Portal para comparar nas próximas fases

## Why This Matters

O Quest Portal (https://www.questportal.com/) é um app de mesa virtual no mesmo espaço do RPGProject. Na hora de discutir as próximas fases, vale comparar a lista dele com o nosso roadmap: o que já planejamos, o que falta e o que não faz sentido para um grupo de amigos iniciantes. É uma referência de mercado, não um modelo a copiar.

## Funcionalidades listadas no site (lido em 2026-12-18; Core salvo onde diz Pro)

- **Mesa:** rastreador de iniciativa; relógios, timers e contadores; cenas que os jogadores abrem; chat da campanha; chat de voz; "histórias da sessão"; convite com um clique (jogadores grátis); feed inicial.
- **Ferramentas do mestre:** notas compartilhadas ou secretas; agenda de sessões com confirmação de presença (RSVP); gravação e transcrição da sessão (Pro).
- **Fichas:** fichas prontas para centenas de sistemas; construtor de ficha sem código; pastas de personagens; avatares.
- **Dados:** dados 3D com fórmulas; skins de dados.
- **Mapas e cenas:** névoa de guerra, paredes e iluminação, tokens e medição, alinhamento de grade.
- **Música:** música da cena que começa junto com a cena; playlists.
- **Biblioteca:** SRDs grátis, marketplace de aventuras e livros, "seus PDFs".
- **IA (Pro, por créditos):** assistente do mestre, Library Link (resposta citando o livro), notas com IA, arte (retratos, cenas, mapas), construtor de aventura, gerar personagens. Ver SEED-001.
- **Plataformas:** web, iOS e Android; "jogar presencial" (mandar a cena para a TV por AirPlay).
- **Preço:** Core US$ 29,99 uma vez ou US$ 2,99/mês, sem IA; Pro US$ 9,99/mês ou US$ 89,99/ano com 1.200 créditos de IA por mês; teste de 30 dias sem cartão.

## Design e tom (o que deu para ver)

- Página de features organizada por área, com selos Core/Pro e abas de filtro ("Todos / Core / só Pro"); cada feature num cartão curto (título, uma linha, "saiba mais").
- Prints da autora: tema escuro, título com serifa grande, rótulo colorido com ícone acima do título ("Game Master Assistant", "Library Link"), chat em cartão arredondado com avatar, botões 👍/👎 e copiar. Cores e fontes exatas não foram levantadas.
- Texto leve, com humor de taverna ("Prep less. Play more.", "Dice may hold grudges.").
- Ferramentas grátis no site como porta de entrada: rolador de dados, gerador de NPC, quiz de personalidade, retratos.

## Onde comparar no nosso roadmap

- Fase 3 (dados): fórmulas e apresentação da rolagem para iniciante.
- Fase 6 (cena, segredos e ferramentas de mesa): iniciativa, relógios e contadores, música da cena, cenas que o jogador abre.
- Fase 7 (resumos e async): "histórias da sessão", gravação e transcrição, agenda com RSVP (o grupo usa Discord).
- v2: IA (SEED-001), mobile, jogar presencial na TV.

## When to Surface

**Trigger:** no `/gsd-discuss-phase` ou `/gsd-ui-phase` das Fases 3, 6 e 7, e no próximo `/gsd-new-milestone`. Seeds só aparecem sozinhas no new-milestone, então há um lembrete no quadro do vault para as fases do v1.

## Scope Estimate

**Medium**: é material de comparação; cada item vira decisão dentro da fase certa.

## Breadcrumbs

- `.planning/ROADMAP.md` Fases 3, 6, 7
- `.planning/REQUIREMENTS.md` §v2
- Quadro `Tasks/RPGProject tasks.md` do vault Work

## Notes

Capturado a pedido da autora em 2026-12-18. Fontes: páginas /, /features, /assistant, /pricing e /mcp do Quest Portal, lidas como texto, mais dois prints enviados pela autora. Conferir de novo na pesquisa, porque produto e preço mudam.
