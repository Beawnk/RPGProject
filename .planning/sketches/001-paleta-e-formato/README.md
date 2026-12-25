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
**Estrelas + Vela** é o visual padrão do app, na versão com enfeites e movimento, que a pessoa pode desligar e ficar com
"Estrelas sem enfeites". Entrou no roadmap como Fase 2.2. Nada está no app ainda.
Temas do futuro próximo: Cápsula, Aurora e Blocos; Hora azul e Café e pêssego.
A lista completa está em `.planning/seeds/SEED-004-temas-visuais-da-campanha.md`.

## Como ver
Abrir `index.html` no navegador. Um arquivo só; as fontes vêm do Google Fonts (sem internet, cai na fonte do Windows).
O endereço guarda a combinação (`#f=3&p=4`). "Segure: ver o atual" troca no mesmo lugar.

A referência é o visual de hoje: "Atual" + "Atual", com os tokens de `apps/desktop/src/index.css`.
O `02.1-UI-PREVIEW.html` original está no commit `0e621d3` e não foi alterado.

## Formatos na página (rodada 6, 2026-12-25)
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

## Fonte do Pixel (em teste, rodada 7)
A fonte da rodada 6 ainda incomoda a autora e os amigos. Com o Pixel escolhido, a página mostra a linha "Letra Pixel", só com fontes
prontas e livres (SIL Open Font License 1.1), todas com os acentos do português. As mensagens ficam sempre em fonte comum.

| Opção | Título | Textos curtos | Observação |
|---|---|---|---|
| Atual | VT323 32px | DotGothic16 16px | rodada 6 |
| [Hero Scroll](https://www.casper.tw/free-fonts/hero-scroll/) | 40px | 20px | pixel com serifa, traço de 1px; só fica exata em múltiplos de 20px |
| [Geist Pixel](https://fontsource.org/fonts/geist-pixel/about) | 28px | 15px | pixel miúdo, a mais fácil de ler; nítida em 100%, 125% e 150% |
| Mista | Pirata One 34px | Geist Pixel 15px | título gótico, resto fácil de ler (recomendada) |
| [Pirata One](https://fonts.google.com/specimen/Pirata+One) | 34px | 18px | gótica, não é pixel; "L" e "I" se parecem |
| [Grenze Gotisch](https://fonts.google.com/specimen/Grenze+Gotisch) | 34px | 18px | gótica, não é pixel; "L" parece "C" |

A Hero Scroll foi baixada do site do autor (arquivo e licença em `fontes/hero-scroll/`) e está embutida no `index.html`.
Testadas e deixadas de fora: Departure Mono e Fusion Pixel (pequenas demais no tamanho exato), Jersey 20 e 25 (grossas), Pixelify Sans
("B" parece "G"), Jacquard 12 e 24 ("A" parece "X", "OOC" parece "DDC"), UnifrakturCook (pesada). A Fantasy Warrior e a Pixelcastle,
góticas pixeladas, não foram testadas: a página delas não dá o arquivo direto, e a licença da segunda só aparece num agregador.
A autora já recusou a gótica pixelada feita para o sketch (rodada 4, `840a02d`) e a Texturina (rodada 5, `62e1187`).

## Paletas
**Na página:** Vela (padrão), Hora azul, Café e pêssego (escolhidas), Sorvete, Rosa antigo, Anoitecer, Cerejeira, Amanhecer, Eclipse.

As que saíram estão em `paletas-guardadas.css`, prontas para colar de volta: Alta costura, Água-viva, Aquário, Vinho, Peônia,
Ameixa, Crepúsculo, Pátina, Damasco, Manuscrito e Lago.

Os códigos dos anexos são a base. Fundos escuros, texto secundário, narração, ação, fala, erro e aviso foram derivados,
para continuar distintos e legíveis.

## O que foi medido
- Contraste de cada texto contra os pixels do fundo, nos 6 formatos e no visual atual com as 10 paletas da página: pior caso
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

## O que falta olhar
- Pixel: a autora gostou da paisagem com movimento; falta escolher a fonte.
- Eclipse: o "Enviar" vermelho fica quase igual ao botão de encerrar sessão. Se virar tema, o botão de perigo precisa se distinguir
  por mais do que a cor.
- Das paletas novas, quais viram tema na Fase 5?
