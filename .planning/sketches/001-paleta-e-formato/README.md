---
sketch: 001
name: paleta-e-formato
question: "Que paleta e que formato (fonte, cantos, bordas, sombras) viram o visual padrão do app?"
winner: "Estrelas (com enfeites) + Vela, fonte do formato (Quicksand)"
tags: [paleta, tipografia, forma, tema]
---

# Sketch 001: Paleta e formato

## Pergunta
Que paleta e que formato viram o visual padrão do app, sem tirar nada do lugar?

## Resposta (autora, 2026-12-25)
**Estrelas + Vela** é o visual padrão do app, com enfeites e movimento que a pessoa pode desligar (Fase 2.2). Nada está no app ainda.
Tudo o que ficou na página vira opção de tema na Fase 5:
- **Formatos:** Estrelas, Cápsula, Aurora, Blocos e Pixel.
- **Paletas:** Vela, Hora azul, Café e pêssego, Rosa antigo, Anoitecer, Cerejeira, Amanhecer e Eclipse.

O que saiu ficou guardado para ideias futuras. A lista completa está em `.planning/seeds/SEED-004-temas-visuais-da-campanha.md`.

## Como ver
Abrir `index.html` no navegador. Um arquivo só; as fontes vêm do Google Fonts (sem internet, cai na fonte do Windows).
O endereço guarda a combinação (`#f=3&p=4`). "Segure: ver o atual" troca no mesmo lugar.

A referência é o visual de hoje: "Atual" + "Atual", com os tokens de `apps/desktop/src/index.css`.
O `02.1-UI-PREVIEW.html` original está no commit `0e621d3` e não foi alterado.

## Formatos na página (final, 2026-12-25)
- **★ Estrelas:** céu com estrelas, moldura grossa, fala com sombra deslocada, avatares pastel, Quicksand. Enfeites: lua, estrelas
  que piscam devagar, serra com pinheiros e uma casa com janelas acesas e fumaça, lampião na barra lateral, estrela cadente a cada 26 s.
- **Estrelas sem enfeites:** o mesmo tema com a opção desligada.
- **Cápsula:** cantos muito redondos, sem bordas, luz no topo, só o "Enviar" brilha, Inter.
- **Aurora:** superfícies chapadas; um degradê claro de três cores no cabeçalho, no "Enviar" e na aba ativa, Figtree.
- **Blocos:** cartões chapados com uma cor por tipo, barra lateral em cápsula, botões de ícone redondos, DM Sans.
- **Pixel:** a rodada 3 (`fdd0dca`) com as bordas da rodada 4. Linha de 1px que perde força no meio e ramo só nos cantos.
  Paisagem no cabeçalho, vela na barra e pontilhado acima da caixa de escrever.
  Movimento em passos de pixel: três estrelas piscam, a chaminé solta fumaça, a janela da torre apaga por uns 3 s a cada 19 s e a chama da vela oscila.

"Reduzir movimento" no sistema para todas as animações. Os enfeites não aparecem no celular.
Saíram a pedido da autora: Grafite (`6c6b28b`), Vidro e Blocos claro (`formatos-guardados.css`).

## Fonte do Pixel
**Hero Scroll**, escolhida pela autora entre seis opções: pixel fina com serifa, feita para diálogo de RPG, com os acentos do português.
20px nos textos curtos e 40px no título (só fica exata em múltiplos de 20px). As mensagens ficam em fonte comum.
Autor: Casper (https://www.casper.tw/free-fonts/hero-scroll/). Licença SIL Open Font License 1.1: se for para o app, o texto da
licença vai junto. Arquivo e licença em `fontes/hero-scroll/`; no `index.html` ela está embutida.

Recusadas pela autora: DotGothic16 com VT323, gótica pixelada feita para o sketch (`840a02d`), Texturina (`62e1187`), Geist Pixel,
Pirata One, Grenze Gotisch e a mistura de Pirata One no título com Geist Pixel no resto (as quatro últimas em `e9ee6b7`).

## Paletas
**Na página:** Vela (padrão), Hora azul, Café e pêssego, Rosa antigo, Anoitecer, Cerejeira, Amanhecer e Eclipse.

As que saíram estão em `paletas-guardadas.css`, prontas para colar de volta: Alta costura, Água-viva, Aquário, Vinho, Peônia,
Ameixa, Crepúsculo, Sorvete, Pátina, Damasco, Manuscrito e Lago.

Os códigos dos anexos são a base. Fundos escuros, texto secundário, narração, ação, fala, erro e aviso foram derivados,
para continuar distintos e legíveis.

## O que foi medido
- Contraste de cada texto contra os pixels do fundo, nos 6 formatos e no visual atual com as 9 paletas da página (contando a atual): pior caso
  4,59:1 (mínimo 4,5:1); Estrelas 5,28:1; Pixel 5,21:1. Texto por cima da serra, com o feed cheio: pior caso 6,16:1.
  Fora da medição: botões desligados, a lista de sessões e o menu "+" abertos, e a opção de fonte com serifa.
- Posição e tamanho das áreas, no desktop e no celular: iguais ao atual. Só a largura do "Enviar" muda, até 3px, por causa da fonte.
- No Blocos a ação ganha fundo, então cada bloco de ação fica 16px mais alto.
- Não medido: o peso das animações em computador fraco (critério da Fase 2.2).

## Pesquisa da rodada 3 (pixel)
- Contorno num tom mais escuro da própria cor, e linha interna um tom ao lado; preto puro pesa demais:
  [Lospec](https://lospec.com/articles/pixel-art-outlines-part-2-using-color)
- Uma só espessura de contorno e um só estilo de canto em tudo: [pixelart.school](https://pixelart.school/learn/pixel-art-game-ui)
- Fonte pixel em título, botão e selo; texto longo em fonte comum: [Fluxes](https://freebies.fluxes.com/blog/best-free-pixel-fonts/)
- Fonte pixel no tamanho nativo, e movimento lento em passos em vez de piscar:
  [Blake Crosley](https://blakecrosley.com/blog/pixel-art-interfaces-on-iphone)

## Para a Fase 5
- Eclipse: o "Enviar" vermelho fica quase igual ao botão de encerrar sessão. O botão de perigo precisa se distinguir por mais do
  que a cor.
