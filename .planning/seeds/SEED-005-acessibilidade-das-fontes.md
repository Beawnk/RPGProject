---
id: SEED-005
status: dormant
planted: 2026-12-25
planted_during: Phase 2 (feed completo e segredos por assento), depois do sketch 001
trigger_when: discuss/UI phase of Phase 5 (temas da campanha); no máximo, um update de acessibilidade logo depois dela
scope: Small
---

# SEED-005: Update de acessibilidade das fontes

## Why This Matters

Os temas trazem fontes com personalidade, e a do formato Pixel é a mais difícil de ler. Quem tem dislexia ou só se cansa com ela
precisa de uma saída sem abrir mão do tema da mesa. Pedido da autora em 2026-12-25.

## O que entra

1. **Tirar a fonte pixelada do formato Pixel:** o tema continua igual (bordas, cores, paisagem), só a letra vira a fonte comum.
2. **Fonte amigável para dislexia em qualquer formato:** troca a fonte de tudo, inclusive títulos e mensagens.

Pela mesma lógica da opção de desligar os enfeites (Fase 2.2), a proposta é que cada pessoa escolha para si, o tema da mesa não
mude para os outros e a escolha continue depois de fechar o app. Confirmar na discussão da fase.

## A decidir

- Qual fonte: comparar OpenDyslexic, Atkinson Hyperlegible e Lexend (conferir licença, acentos e tamanho do arquivo) e **testar com quem
  vai usar**. A preferência varia de pessoa para pessoa.
- Se vale oferecer também mais espaço entre letras e linhas.
- As duas opções viram um controle só ("Letra: do tema / comum / para dislexia")? É mais simples que dois botões e cobre os dois casos.
- Onde fica: junto da opção de desligar os enfeites (Fase 2.2).

## Cuidados

- A fonte sai de uma variável CSS desde a Fase 2.2, para esta troca não mexer nos componentes.
- Fonte mais larga pode quebrar linha: conferir botões, abas e o título no celular em todos os formatos.
- Cada fonte é um arquivo novo no app: precisa da aprovação da autora.

## Breadcrumbs

- `.planning/seeds/SEED-004-temas-visuais-da-campanha.md` (temas)
- `.planning/sketches/001-paleta-e-formato/README.md` (seção "Fonte do Pixel")
