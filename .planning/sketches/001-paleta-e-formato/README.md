---
sketch: 001
name: paleta-e-formato
question: "Que paleta e que formato (fonte, cantos, bordas, sombras) viram o visual padrão do app?"
winner: "3 Estrelas + 4 Vela, fonte do formato (Quicksand)"
tags: [paleta, tipografia, forma, tema]
---

# Sketch 001: Paleta e formato

## Pergunta
Que paleta e que formato viram o visual padrão do app, sem tirar nada do lugar?

## Resposta (autora, 2026-12-25)
**Estrelas + Vela**, com a fonte do formato, é o visual padrão do app (marcado com ★ na página).
Temas do futuro próximo: Cápsula, Aurora e Blocos; Hora azul e Café e pêssego. Os outros ficam como ideias.
A lista completa está em `.planning/seeds/SEED-004-temas-visuais-da-campanha.md`. Nada entrou no app ainda.

## Como ver
Abrir `index.html` no navegador. Um arquivo só; as fontes vêm do Google Fonts (sem internet, cai na fonte do Windows).
O endereço guarda a combinação (`#f=3&p=4`). "Segure: ver o atual" troca no mesmo lugar.

A referência é o visual de hoje: "Atual" + "Atual", com os tokens de `apps/desktop/src/index.css`.
O `02.1-UI-PREVIEW.html` original está no commit `0e621d3` e não foi alterado.

## Formatos
- **1 Vidro:** painéis translúcidos sobre um brilho da paleta, cápsulas com borda fina, Poppins.
- **2 Cápsula:** cantos muito redondos, sem bordas, luz no topo, só o "Enviar" brilha, Inter. (Era o 3 na rodada 1.)
- **3 Estrelas:** céu com estrelas nas margens do feed, moldura grossa, fala com sombra deslocada, avatares pastel, Quicksand.
- **4 Aurora:** superfícies chapadas e sem bordas; um degradê claro de três cores no cabeçalho, no "Enviar" e na aba ativa, Figtree.
- **5 Blocos:** cartões chapados com uma cor por tipo (narração, ação, fala), barra lateral em cápsula, botões de ícone redondos, DM Sans.
- **6 Blocos claro:** o mesmo 5 em fundo claro, como na referência. As cores claras são derivadas da paleta escolhida.
- **7 Pixel (rodada 3):** refeito porque a primeira versão cansava a vista (letra grossa em tudo, molduras claras de 2px, fundo
  quadriculado; está no commit `2dc993f`). Agora: linha de 1px um tom acima do painel, canto em degrau, ícones de linha 16x16,
  DotGothic16 só em textos curtos (nome, botão, aba) e VT323 no título. Personalidade: casarão, pinheiros e lua no
  cabeçalho, vela na barra lateral (a chama troca a cada 1,2 s e para com "reduzir movimento"), cruzes nos cantos da
  narração e pontilhado no rodapé do feed.

O Grafite (rodada 1) saiu a pedido da autora; está no commit `6c6b28b`.

## Paletas
1 Alta costura · 2 Água-viva · 3 Aquário · 4 Vela · 5 Hora azul · 6 Vinho · 7 Peônia · 8 Café e pêssego · 9 Ameixa · 10 Crepúsculo

Os códigos dos anexos são a base. Texto secundário, narração, ação, fala, erro e aviso foram derivados,
para continuar distintos e legíveis.

## O que foi medido
- Contraste de cada texto contra os pixels do fundo, nos 7 formatos com as 11 paletas (77 combinações): pior caso 4,55:1 (mínimo 4,5:1). O Pixel novo: pior caso 4,93:1.
  Fora da medição: botões desligados, a lista de sessões e o menu "+" abertos, e a opção de fonte com serifa.
- Posição e tamanho das áreas, no desktop e no celular: iguais ao atual. Só a largura do "Enviar" muda, até 5px, por causa da fonte.
- Nos formatos 5 e 6 a ação ganha fundo, então cada bloco de ação fica 16px mais alto.

## Pesquisa da rodada 3 (pixel)
- Contorno num tom mais escuro da própria cor, e linha interna um tom ao lado; preto puro pesa demais:
  [Lospec](https://lospec.com/articles/pixel-art-outlines-part-2-using-color)
- Uma só espessura de contorno e um só estilo de canto em tudo: [pixelart.school](https://pixelart.school/learn/pixel-art-game-ui)
- Fonte pixel em título, botão e selo; texto longo em fonte comum: [Fluxes](https://freebies.fluxes.com/blog/best-free-pixel-fonts/)
- Fonte pixel no tamanho nativo, e movimento lento em passos em vez de piscar:
  [Blake Crosley](https://blakecrosley.com/blog/pixel-art-interfaces-on-iphone)

## O que olhar
- O "Enviar" se destaca? Nas paletas neutras (1, 2, 3 e 7) ele fica mais discreto, menos no 4 e no 6.
- Dá para diferenciar narração, ação e fala de relance?
- Cansa numa sessão de 3 horas?
