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
O endereço guarda a combinação (`#f=2&p=4`). "Segure: ver o atual" troca no mesmo lugar.

A referência é o visual de hoje: "Atual" + "Atual", com os tokens de `apps/desktop/src/index.css`.
O `02.1-UI-PREVIEW.html` original está no commit `0e621d3` e não foi alterado.

## Formatos (anexos 1 a 3 da autora, só a forma)
- **1 Vidro:** painéis translúcidos sobre um brilho da paleta, cápsulas com borda fina, Poppins.
- **2 Grafite:** painéis em degradê com borda na cor de destaque, feed como poço escuro, avatares coloridos, Manrope.
- **3 Cápsula:** cantos muito redondos, sem bordas, luz no topo, só o "Enviar" brilha, Inter.

## Paletas (anexos 4 a 11)
1 Alta costura · 2 Água-viva · 3 Aquário · 4 Vela · 5 Hora azul · 6 Vinho · 7 Peônia · 8 Café e pêssego

Os códigos dos anexos são a base. Texto secundário, narração, ação, fala, erro e aviso foram derivados,
para continuar distintos e legíveis.

## O que foi medido
- Contraste de cada texto contra os pixels do fundo, nas 36 combinações: pior caso 4,79:1 (mínimo 4,5:1). Botões desligados ficam fora.
- Posição e tamanho das áreas: iguais ao atual. Só a largura do "Enviar" muda, até 5px, por causa da fonte.

## O que olhar
- O "Enviar" se destaca? Nas paletas neutras (1, 2, 3 e 7) ele fica mais discreto.
- Dá para diferenciar narração, ação e fala de relance?
- Cansa numa sessão de 3 horas?
