---
sketch: 001
name: paleta-e-formato
question: "Que paleta e que formato (fonte, cantos, bordas, sombras) viram o visual padrão do app?"
winner: null
tags: [paleta, tipografia, forma, tema]
---

# Sketch 001: Paleta e formato

## Pergunta
Que paleta e que formato viram o visual padrão do app, sem tirar nada do lugar?

## Como ver
Abrir `index.html` no navegador. Um arquivo só; as fontes vêm do Google Fonts (sem internet, cai na fonte do Windows).
O endereço guarda a combinação (`#f=3&p=4`). "Segure: ver o atual" troca no mesmo lugar.

A referência é o visual de hoje: "Atual" + "Atual", com os tokens de `apps/desktop/src/index.css`.
O `02.1-UI-PREVIEW.html` original está no commit `0e621d3` e não foi alterado.

## Formatos (rodada 2, 2026-12-24)
- **1 Vidro:** painéis translúcidos sobre um brilho da paleta, cápsulas com borda fina, Poppins.
- **2 Cápsula:** cantos muito redondos, sem bordas, luz no topo, só o "Enviar" brilha, Inter. (Era o 3 na rodada 1.)
- **3 Estrelas:** céu com estrelas nas margens do feed, moldura grossa, fala com sombra deslocada, avatares pastel, Quicksand.
- **4 Aurora:** superfícies chapadas e sem bordas; um degradê claro de três cores no cabeçalho, no "Enviar" e na aba ativa, Figtree.
- **5 Blocos:** cartões chapados com uma cor por tipo (narração, ação, fala), barra lateral em cápsula, botões de ícone redondos, DM Sans.
- **6 Blocos claro:** o mesmo 5 em fundo claro, como na referência. As cores claras são derivadas da paleta escolhida.
- **7 Pixel:** sem referência da autora. Molduras de 2px, cantos em degrau, narração como caixa de diálogo de RPG antigo, ícones 8x8
  desenhados para o sketch, Jersey 10 na interface. O texto das mensagens fica na fonte normal, para ler horas sem cansar.

O Grafite (rodada 1) saiu a pedido da autora; está no commit `6c6b28b`.

## Paletas
1 Alta costura · 2 Água-viva · 3 Aquário · 4 Vela · 5 Hora azul · 6 Vinho · 7 Peônia · 8 Café e pêssego · 9 Ameixa · 10 Crepúsculo

Os códigos dos anexos são a base. Texto secundário, narração, ação, fala, erro e aviso foram derivados,
para continuar distintos e legíveis.

## O que foi medido
- Contraste de cada texto contra os pixels do fundo, nos 7 formatos com as 11 paletas (77 combinações): pior caso 4,55:1 (mínimo 4,5:1).
  Fora da medição: botões desligados, a lista de sessões e o menu "+" abertos, e a opção de fonte com serifa.
- Posição e tamanho das áreas, no desktop e no celular: iguais ao atual. Só a largura do "Enviar" muda, até 5px, por causa da fonte.
- Nos formatos 5 e 6 a ação ganha fundo, então cada bloco de ação fica 16px mais alto.

## O que olhar
- O "Enviar" se destaca? Nas paletas neutras (1, 2, 3 e 7) ele fica mais discreto, menos no 4 e no 6.
- Dá para diferenciar narração, ação e fala de relance?
- Cansa numa sessão de 3 horas?
