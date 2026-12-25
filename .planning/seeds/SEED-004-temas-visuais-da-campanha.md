---
id: SEED-004
status: dormant
planted: 2026-12-25
planted_during: Phase 2.1 (UI-SPEC pronto), estudo visual do sketch 001
trigger_when: discuss/UI phase of Phase 5 (tema da campanha, PLAT-05)
scope: Medium
---

# SEED-004: Temas visuais da campanha

## Why This Matters

No sketch 001 a autora escolheu o visual padrão e já separou quais temas quer oferecer depois. Assim a Fase 5 começa com
os temas desenhados e o contraste medido, sem refazer o estudo.

Tudo está em `.planning/sketches/001-paleta-e-formato/index.html` (abrir no navegador). O CSS de cada formato fica sob
`[data-f="N"]` e o de cada paleta sob `[data-p="N"]`. Formato e paleta são independentes: qualquer um combina com qualquer outro.

## Padrão do app (escolhido em 2026-12-25, vai na Fase 2.2)

**Estrelas com enfeites (f8) + Vela (p4)**, com a fonte do formato (Quicksand). Os enfeites vêm ligados e a pessoa pode desligar:
sem eles, o tema é o "Estrelas sem enfeites" (f3).

## Opções de tema da Fase 5 (lista final da autora, 2026-12-25)

- **Formatos:** Estrelas (f8, padrão), Cápsula (f2), Aurora (f4), Blocos (f5), Pixel (f7, fonte Hero Scroll)
- **Paletas:** Vela (p4, padrão), Hora azul (p5), Café e pêssego (p8), Rosa antigo (p12), Anoitecer (p15), Cerejeira (p17),
  Amanhecer (p18), Eclipse (p20)

## Ideias para depois

Fora da página, em `.planning/sketches/001-paleta-e-formato/`:

- **Formatos** (`formatos-guardados.css`): Vidro (f1), Blocos claro (f6)
- **Paletas** (`paletas-guardadas.css`): Alta costura (p1), Água-viva (p2), Aquário (p3), Vinho (p6), Peônia (p7), Ameixa (p9),
  Crepúsculo (p10), Sorvete (p11), Pátina (p13), Damasco (p14), Manuscrito (p16), Lago (p19)
- **Fora:** Grafite, retirado a pedido da autora (commit `6c6b28b`)

## O que a Fase 5 precisa decidir

- O mestre escolhe formato e paleta em separado, ou temas prontos com nome (menos opções para o iniciante)?
- Cada formato tem sua fonte. Elas precisam ir dentro do app (arquivos novos, aprovação da autora).
- Eclipse tem o "Enviar" vermelho, quase igual ao botão de perigo: distinguir os dois.
- Vidro e Cápsula usam desfoque: medir em computador fraco antes de oferecer.
- Vinho precisa de um token a mais, porque o fundo do botão é diferente da cor de destaque do texto.
- O Pixel também tem enfeites com movimento (paisagem e vela): a opção de desligar da Fase 2.2 vale para ele.
- Enfeites com movimento: medir o custo em computador fraco e dar um jeito de desligar dentro do app.
