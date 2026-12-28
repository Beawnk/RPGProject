---
id: SEED-007
status: dormant
planted: 2026-12-27
planted_during: Phase 2.1 (gsd-ui-phase, telas de carregando)
trigger_when: when Phase 2.3 has shipped with Cassiopeia, or when working on ornaments and themes (Phase 5)
scope: Small
---

# SEED-007: Várias constelações reais, sorteadas a cada tela de carregando

## Why This Matters

Ideia da autora em 2026-12-27, ao escolher a Cassiopeia para as telas de carregando: ter várias constelações reais, que aparecem ao acaso. Dá surpresa e personalidade a uma espera que se repete todo dia.

## A ideia

- Cada carregamento sorteia uma constelação da lista, sem repetir a última.
- O traço é o da Cassiopeia da Phase 2.3: mesma estrela, mesma linha, mesmo ritmo, duas estrelas soltas.
- As posições vêm de catálogo, não de memória.

## When to Surface

**Trigger:** depois que a Phase 2.3 fechar com a Cassiopeia, ou no próximo trabalho de enfeites e temas (Phase 5).

## Scope Estimate

**Small**: uma lista de figuras e um sorteio; o componente já existe.

## Notes

- A Escorpião já está desenhada no traço certo (rodada 3): estrelas (x, y, escala) 153,30.8,1 · 144.7,43.5,1 · 131.2,54.3,.85 · 110.3,28.5,1.3 · 99.3,28.4,.85 · 67.9,35.6,1 · 53.4,45.9,.85 · 36.1,57.6,.85 · 22.5,49.2,.85 · 7,32.9,1 · 16.5,15.5,1 · 29.1,14.4,1; soltas 66,12 e 104,60 (0.7); caixa 160 × 72.
- Cruzeiro do Sul e Órion foram desenhadas na rodada 2 com outro traço, que a autora não quis: refazer no traço certo. As duas são as que um iniciante brasileiro mais reconhece.
- Catálogo usado: Yale Bright Star Catalogue 5, J2000 (https://github.com/brettonw/YaleBrightStarCatalog).

## Breadcrumbs

- `.planning/phases/02.3-celular-carregando-e-textos/02.3-CONTEXT.md` (D-28)
- `.planning/phases/02.1-mensagens-em-blocos-e-respostas/02.1-UI-SPEC.md`
- `apps/desktop/src/features/ornaments/drawings.tsx`
