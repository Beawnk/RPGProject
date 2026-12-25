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
- **3B Estrelas vivo (rodada 4, experimento):** o mesmo 3 com enfeites: lua, estrelas que piscam devagar, serra com pinheiros
  e uma casa com janelas acesas e fumaça no fundo do feed, lampião na barra lateral e uma estrela cadente a cada 26 s.
  O 3 original continua separado, sem mudança.
- **7 Pixel (rodada 4):** bordas e fontes refeitas pelas referências da autora (dois kits de interface de fantasia). Linha de 1px
  que perde força no meio, ramo com voluta só nos cantos dos painéis, narração como faixa que some dos lados, botões com base de 3px.
  A paisagem e a vela da rodada 3 ficaram. Versões anteriores: `2dc993f` (rodada 2) e `fdd0dca` (rodada 3).
  Os enfeites foram desenhados para o sketch; nada foi copiado dos kits, que são pagos.

"Reduzir movimento" no sistema para todas as animações. Os enfeites não aparecem no celular.

## Fonte do Pixel
`mesa-gotica-pixel.ttf` (embutida no `index.html`) foi gerada para o sketch: Grenze Gotisch em pixels, no tamanho nativo de 18px.
As maiúsculas que confundiam (o "L" parecia "C", o "A" parecia "R", o "T" parecia "C") vieram da Grenze, da mesma família.
Tem os acentos do português. As duas são livres (SIL Open Font License 1.1, https://openfontlicense.org), e a derivada segue
a mesma licença: se for para o app, o texto da licença vai junto. Usar em 18px ou 36px, e só em textos curtos.

O Grafite (rodada 1) saiu a pedido da autora; está no commit `6c6b28b`.

## Paletas
**Escolhidas:** Vela (padrão), Hora azul, Café e pêssego.
**Em teste (rodada 4, anexos 3 a 11):** Sorvete · Rosa antigo · Pátina · Damasco · Anoitecer · Manuscrito · Cerejeira · Amanhecer · Lago

As não escolhidas saíram da página e estão em `paletas-guardadas.css`, prontas para colar de volta: Alta costura, Água-viva,
Aquário, Vinho, Peônia, Ameixa e Crepúsculo.

Os códigos dos anexos são a base. Fundos escuros, texto secundário, narração, ação, fala, erro e aviso foram derivados,
para continuar distintos e legíveis.

Os códigos dos anexos são a base. Texto secundário, narração, ação, fala, erro e aviso foram derivados,
para continuar distintos e legíveis.

## O que foi medido
- Contraste de cada texto contra os pixels do fundo, nos 8 formatos (e no visual atual) com as 13 paletas da página: pior caso
  4,59:1 (mínimo 4,5:1); Pixel 5,21:1; Estrelas vivo 5,28:1. Texto por cima da serra, com o feed cheio: pior caso 6,16:1.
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
- O "Enviar" se destaca? Na Cerejeira e no Lago ele fica mais discreto.
- Os enfeites do 3B distraem numa conversa longa?
- Dá para diferenciar narração, ação e fala de relance?
- Cansa numa sessão de 3 horas?
