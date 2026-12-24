# Roteiro do teste em dois computadores (Fase 2)

Siga na ordem. Dá para parar no fim de qualquer bloco e continuar outro dia.

**Como responder:** marque cada linha com `ok`, `não` ou `pulei`. Se for `não`, conte o que apareceu (um print ajuda). Pode me mandar só os números, por exemplo: "2.3 não, o jogador 2 viu o aviso; o resto do bloco 2 ok".

## Quem é quem

| Papel | Quem | Onde |
| --- | --- | --- |
| **Mestre** | Você | Computador A, app instalado novo |
| **Jogador 1** | O amigo iniciante | Computador B, versão web no navegador normal |
| **Jogador 2** | Outra pessoa, ou você mesma | Outro navegador (ex.: Firefox) ou uma janela anônima |

- Versão web: https://rpgmesa.bsineleck.workers.dev
- O mestre **nunca** usa janela anônima: ao fechar, o lugar dele se perde para sempre.
- Se o jogador 2 estiver em janela anônima, só feche no fim do teste.

---

## Bloco 0: Preparar

- [ ] **0.1** Baixe `mesa-de-rpg-windows-nsis` no fim da [página do CI](https://github.com/Beawnk/RPGProject/actions/runs/51439067140) (logada no GitHub), extraia o `.zip` e instale por cima do app antigo.
  **Esperado:** o app abre, com o seu nome e as mesas antigas em "Minhas mesas".
- [ ] **0.2** O SmartScreen ou o Kaspersky reclamaram? Anote o que disseram.
- [ ] **0.3** No app, clique em "Criar mesa" e dê um nome.
  **Esperado:** aparece "A mesa está pronta", com o botão "Abrir Sessão 1".
- [ ] **0.4** No menu "⋯" do canto de cima, "Convidar" → "Gerar convite" → "Copiar mensagem de convite". Mande aos jogadores, e eles entram.
  **Esperado:** os três aparecem online na aba "Participantes".

## Bloco 1: Abrir a sessão

- [ ] **1.1** **Antes** de abrir a sessão, olhe a tela de um jogador.
  **Esperado:** "A história ainda não começou". Ele não escreve na história, mas escreve na Conversa.
- [ ] **1.2** Mestre: "Abrir Sessão 1", com o título "O porão".
  **Esperado:** a linha "Sessão 1 começou" aparece para os três na hora.
- [ ] **1.3** Mestre narra algo. Jogador 1 manda uma Ação e uma Fala.
  **Esperado:** tudo chega aos três sem recarregar.

## Bloco 2: Sussurro (critério 1)

O destinatário fica no botão "Para: Todos", perto da caixa de texto.

- [ ] **2.1** Mestre: troque para "Só para:" jogador 1 e envie um sussurro na história.
  **Esperado:** o jogador 1 vê "Sussurro de (seu nome) para você".
- [ ] **2.2** Olhe a tela do jogador 2.
  **Esperado:** nada, nem o texto nem um aviso de que houve sussurro.
- [ ] **2.3** Jogador 2 fecha e abre a mesa de novo.
  **Esperado:** continua sem ver nada.
- [ ] **2.4** Jogador 1 clica em "Responder em sussurro" e responde.
  **Esperado:** só você e ele veem.
- [ ] **2.5** Jogador 1 sussurra para o jogador 2, na história.
  **Esperado:** na sua aba "História" aparece só "(nomes) estão sussurrando · Ver", sem o texto. A aba "Sussurros" mostra um número.
- [ ] **2.6** Mestre clica em "Ver".
  **Esperado:** abre a aba "Sussurros" no sussurro certo, com o texto.
- [ ] **2.7** Antes de enviar um sussurro, deu para perceber que ele não ia para todos? Alguém quase mandou para a pessoa errada?

**Antes de seguir, os três voltam o destino para "Todos".**

## Bloco 3: Conversa e edição (critério 2)

- [ ] **3.1** Mestre e jogador 1 trocam mensagens na aba "Conversa".
  **Esperado:** chegam na hora e não aparecem na história.
- [ ] **3.2** A Conversa parece mais discreta que a história? (opinião sua)
- [ ] **3.3** Jogador 1 fica na aba "Participantes". Mestre manda 3 mensagens na Conversa.
  **Esperado:** a aba "Conversa" dele mostra "3", e o número some quando ele abre.
- [ ] **3.4** Jogador 1 edita uma mensagem dele, no lápis do canto da mensagem.
  **Esperado:** o texto muda para todos, com a marca "editada", sem a tela pular.
- [ ] **3.5** Jogador 1 edita a mesma mensagem outra vez. Mestre clica em "editada".
  **Esperado:** abre a versão atual, a do meio e a original, com data e hora.
- [ ] **3.6** Procure o lápis na mensagem de outra pessoa.
  **Esperado:** não existe. Cada um só edita o que escreveu.

## Bloco 4: Queda de conexão (critério 4)

Em cada queda, quem ficou conectado **continua escrevendo mensagens numeradas** (1, 2, 3…). Assim é fácil ver se falta ou repete alguma.

**4A. Wi-Fi desligado (computador B)**

- [ ] **4.1** Desligue o Wi-Fi por uns 2 minutos, enquanto o mestre manda de 1 a 5.
  **Esperado:** aparece "Conexão perdida. Tentando reconectar…", que depois vira "Não foi possível reconectar". O aviso pode levar pouco mais de 1 minuto para aparecer, e isso é normal.
- [ ] **4.2** Ainda sem Wi-Fi e com o aviso na tela, comece a escrever algo.
  **Esperado:** o texto não some, e aparece "Sem conexão. Seu texto fica guardado aqui."
- [ ] **4.3** Ligue o Wi-Fi. Se demorar, clique em "Tentar agora".
  **Esperado:** "Conectado de novo.", e as mensagens de 1 a 5 aparecem uma vez cada, em ordem.

**4B. Notebook dormindo**

- [ ] **4.4** Feche a tampa por uns 5 minutos, enquanto o outro lado manda de 6 a 10. Abra de novo.
  **Esperado:** as mensagens de 6 a 10 aparecem uma vez cada. Quem dormiu pode continuar "online" para os outros por até 2 minutos e meio.

**4C. Servidor reiniciando (opcional)**

- [ ] **4.5** Com todos na mesa, rode o deploy no computador do projeto e continue escrevendo durante ele:

  ```powershell
  npm run deploy --prefix "S:\Documentos\Code\RPGProject"
  ```

  **Esperado:** no máximo um aviso rápido de reconexão, e nenhuma mensagem perdida ou repetida.

**No fim do bloco**

- [ ] **4.6** Compare as telas: os dois computadores têm exatamente as mesmas mensagens?
- [ ] **4.7** O aviso de conexão apareceu alguma vez **sem** queda de verdade?

## Bloco 5: Recuperar o lugar (critério 5)

É o teste mais importante com o iniciante. **Não ajude nem explique.** Só observe e anote onde ele parou para pensar.

- [ ] **5.1** Deixe a mesa **aberta** no navegador antigo do jogador 1.
- [ ] **5.2** Mestre: aba "Participantes" → "⋯" ao lado do jogador 1 → "Gerar código de recuperação" → "Gerar código" → "Copiar mensagem para (nome)". Mande para ele.
- [ ] **5.3** Peça só isto: "entra por outro computador (ou outro navegador) usando essa mensagem". Não pode ser o navegador do jogador 2.
  **Esperado:** ele entra sozinho, em "Entrar com código" → "Recuperar meu lugar".
- [ ] **5.4** **Ele precisou de ajuda?** Onde hesitou? (esta resposta é obrigatória)
- [ ] **5.5** Olhe a tela nova dele.
  **Esperado:** o mesmo nome, com as mensagens antigas e o sussurro do bloco 2.
- [ ] **5.6** Olhe o navegador antigo.
  **Esperado:** "Seu lugar foi para outro aparelho", sem aviso de conexão perdida.
- [ ] **5.7** Tente usar o mesmo código de novo, em qualquer outro navegador.
  **Esperado:** "Este código de recuperação já foi usado."

## Bloco 6: Lista de sessões e mesa antiga

- [ ] **6.1** No app, abra uma mesa criada na Fase 1.
  **Esperado:** as mensagens antigas estão na "Sessão 1", já encerrada, e nada sumiu.
- [ ] **6.2** Na mesa nova, passe o mouse **rápido** pela faixa da borda esquerda. Depois, deixe o mouse **parado** nela.
  **Esperado:** passando rápido não abre; parado, abre a lista de sessões.
- [ ] **6.3** Com a lista aberta, clique na caixa de texto para escrever.
  **Esperado:** o primeiro clique só fecha a lista, e o segundo entra na caixa. **Isso incomoda?** (decisão sua)
- [ ] **6.4** Mandem umas 60 mensagens curtas, divididas entre vocês. Feche e abra a mesa, e role até o começo da sessão.
  **Esperado:** as antigas vão carregando, a linha que você lia não pula, e nada trava.

Se aparecer "Muitas tentativas seguidas", é o limite do servidor funcionando: espere um minuto.

## Bloco 7: De um dia para o outro (critério 3)

- [ ] **7.1** Hoje: deixe a sessão **aberta** e feche o app.
- [ ] **7.2** Amanhã: abra o app e a mesa, e escreva algo na história.
  **Esperado:** você cai na mesma sessão, ainda aberta, com a separação entre "Ontem" e "Hoje".
- [ ] **7.3** Mestre: menu "⋯" de cima → "Encerrar Sessão 1" → "Encerrar sessão".
  **Esperado:** todos veem "Sessão 1 encerrada" com data e hora, e ninguém mais escreve na história.
- [ ] **7.4** Role até o começo da sessão.
  **Esperado:** o início mostra a data de ontem, e o fim, a de hoje.
- [ ] **7.5** Mestre: "Reabrir Sessão 1".
  **Esperado:** dá para escrever de novo, e a linha "reabriu a sessão" aparece.
- [ ] **7.6** Mestre: na lista de sessões, "Abrir Sessão 2" → "Encerrar e abrir a Sessão 2".
  **Esperado:** a história começa limpa para todos, e a Sessão 1 continua na lista para ler.

## Bloco 8: Impressões gerais

- [ ] **8.1** Algum texto apareceu em inglês, com código de erro ou difícil de entender?
- [ ] **8.2** O Kaspersky ou o Windows reclamaram em algum momento durante o uso?
- [ ] **8.3** O que o iniciante perguntou ou não achou sozinho?

---

## Se tiver pouco tempo

Faça primeiro os blocos **2, 4A, 4B e 5**, que são os que os testes automáticos não substituem. O bloco 7 só precisa que a sessão fique aberta de um dia para o outro.

## Relação com o plano 02-16

| Item do plano | Blocos |
| --- | --- |
| 1. Sussurro | 2 |
| 2. Conversa e edição | 3 |
| 3. Sessão de um dia para o outro | 7 |
| 4. Queda | 4 |
| 5. Recuperar o lugar | 5 |
| 6. Mesa antiga | 6.1 |
| 7. Duas dúvidas | 6.2 a 6.4 |
| 8. Textos e antivírus | 0.2, 8 |
