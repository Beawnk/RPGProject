# Mesa de RPG

Uma mesa virtual de RPG para jogar com amigos, ao vivo, cada um no seu computador. O mestre cria uma mesa, manda um código (ou link) de convite, e os jogadores entram só com um nome, sem cadastro nem senha. Na mesa, o mestre narra e os jogadores respondem com ações e falas, e tudo aparece na hora para todo mundo, junto com a lista de quem está com a mesa aberta. Funciona como app de Windows (Tauri) e também direto no navegador, os dois falando com o mesmo servidor.

O público principal são grupos em que a maioria nunca jogou RPG: toda a interface é em português e foi pensada para quem não conhece notação de dados nem regras.

**Versão no ar (navegador):** https://rpgmesa.bsineleck.workers.dev

## Status

**Três de dez fases prontas:** a mesa ao vivo, o feed completo com segredos por assento e o visual Estrelas + Vela, testados com um amigo em dois computadores. A quarta, de mensagens em blocos e respostas, está pronta no código e ainda vai ser testada em aparelhos de verdade e publicada: a versão no ar não tem essas duas novidades.

O que o app já faz:

- **Visual Estrelas + Vela:** um céu de noite, com lua, estrelas, serra e lampião. Os enfeites animados vêm ligados, e cada pessoa pode desligá-los em "Enfeites", no menu ⋯, e ficar só com o tema. A escolha fica guardada no aparelho.
- **Mesa ao vivo:** criar uma mesa, convidar por código ou link, entrar só com um nome, trocar narração, ações e falas na hora e ver quem está online.
- **Ação e fala na mesma mensagem:** o "+" junta várias ações e falas, na ordem que a pessoa quiser, e elas chegam inteiras, sem ninguém cortar no meio.
- **Respostas:** dá para responder a uma mensagem, na história e na Conversa (no celular, segurando a mensagem). A citação leva até a original e "Voltar para a resposta" traz de volta. A resposta a um sussurro vai só para quem está nele, e o mestre continua lendo tudo.
- **Ir para o fim:** um botão leva direto às últimas mensagens, mesmo numa história longa.
- **Sussurros:** uma mensagem só para quem você escolher. O servidor nem manda o texto para os outros jogadores; o mestre lê todos.
- **Conversa:** um espaço para falar fora da história, com aviso do que você ainda não leu.
- **Sessões:** o mestre abre e encerra cada sessão, e dá para reler as antigas desde o começo.
- **Edição com versões:** quem escreveu pode corrigir a mensagem. Ela ganha a marca "editada", e quem a recebeu pode ver os textos anteriores.
- **Conexão que volta sozinha:** se a internet cair ou o notebook dormir, o app busca o que faltou, sem repetir nem perder mensagem.
- **Recuperação de lugar:** com um código do mestre, um jogador volta ao próprio lugar em outro aparelho.

Nas próximas fases entram: dados rolados pelo servidor (que ninguém consegue forjar), contas de usuário, fichas por sistema de RPG, jogo assíncrono com avisos e, no v2, uma IA que pode mestrar.

## Prints

![A mesa do mestre: narração, um sussurro, uma mensagem com ação e fala e a resposta a ela, com a Conversa ao lado](docs/prints/mesa.png)

| Primeira abertura                                                                        | Um sussurro, como quem recebeu vê                                                                                                      |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| ![Tela de início com "Entrar com código" e "Criar uma mesa"](docs/prints/inicio.png)     | ![Mesa de uma jogadora com um sussurro do mestre só para ela](docs/prints/sussurro.png)                                                |
| **Convite por código ou link**                                                           | **Sessões da campanha**                                                                                                                |
| ![Janela de convite com o código, o link e a validade](docs/prints/convite.png)          | ![Lista de sessões aberta ao lado da história](docs/prints/sessoes.png)                                                                |
| **Quem está online**                                                                     | **No celular**                                                                                                                         |
| ![Lista de participantes, com quem está online e offline](docs/prints/participantes.png) | <img src="docs/prints/celular.png" alt="A mesa numa tela de celular, com uma resposta e a citação da mensagem respondida" width="280"> |

A cena é inventada. As imagens saem de `node scripts/ui-measure.mjs prints`, que abre o app num navegador com dados de mentira.

## Stack

| Parte                 | Tecnologia                                                                                |
| --------------------- | ----------------------------------------------------------------------------------------- |
| App (cliente)         | React 19, Redux Toolkit, React Router, TypeScript, Tailwind CSS 4                         |
| App de Windows        | Tauri 2 (Rust + WebView2), instalador NSIS gerado no GitHub Actions                       |
| Servidor              | Cloudflare Workers + Durable Objects com SQLite (um objeto por mesa), Hono                |
| Tempo real            | WebSocket com a Hibernation API (conexão parada não custa nada)                           |
| Regras compartilhadas | Pacote `packages/core` em TypeScript puro, com validação em Zod                           |
| Testes                | Vitest (inclusive testes com Durable Objects e WebSockets reais no runtime da Cloudflare) |

A letra do app é a [Quicksand](https://github.com/google/fonts/tree/main/ofl/quicksand), baixada do repositório google/fonts e usada sem cortes nem conversão, sob a licença SIL Open Font License 1.1 (texto em [`apps/desktop/src/fonts/OFL.txt`](apps/desktop/src/fonts/OFL.txt)).

## Estrutura

```
packages/core   regras e protocolo puros (sem framework), usados pelo app e pelo servidor
apps/server     o Worker: rotas HTTP, a mesa (Durable Object) e o diretório de aparelhos e convites
apps/desktop    o app React (SPA), também empacotado pelo Tauri em src-tauri/
scripts/        verificação de versões, teste de fumaça, medidas e fotos das telas, servidor local
```

## Como rodar localmente

Precisa do Node 26 e, para o app de Windows, do Rust (MSVC) e do WebView2.

```powershell
npm install
npm run build
npm run dev:server
```

Em outro terminal, a versão web (abre em http://localhost:5173):

```powershell
npm run dev:web
```

Ou o app de Windows em modo de desenvolvimento:

```powershell
npm run tauri -w apps/desktop -- dev
```

## Testes

```powershell
npm test
npm run typecheck
npm run lint
```

Teste de fumaça ponta a ponta, contra qualquer servidor. Com um mestre e dois jogadores de mentira, ele passa por convite, presença, sessão, narração, ação e fala na mesma mensagem, Conversa, respostas, sussurro, edição com versões, queda de conexão e recuperação de lugar em um quarto aparelho. No sussurro e na resposta a ele, confere o texto bruto do que o outro jogador recebeu, ao vivo e em cinco leituras da mesa, e falha se achar qualquer parte do segredo. Também tenta responder a um sussurro para mais gente e confere que o servidor recusa:

```powershell
npm run smoke -- http://localhost:8787
npm run smoke:local
npm run smoke:prod
```

`smoke:local` sobe o `wrangler dev` sozinho, roda o teste e desliga só o processo que ele abriu. `smoke:prod` testa o servidor publicado (cria uma mesa descartável).

## Deploy

O deploy do servidor é manual (nenhum segredo fica no CI). Na primeira vez, faça login na Cloudflare:

```powershell
npx wrangler login
```

Depois, para publicar o servidor e a versão web juntos:

```powershell
npm run deploy
```

O instalador de Windows sai do GitHub Actions a cada push, como artefato `mesa-de-rpg-windows-nsis`.

## Aviso para Windows

O instalador não tem assinatura de código paga. Na primeira instalação o Windows pode mostrar "O Windows protegeu o computador": clique em "Mais informações" e depois em "Executar assim mesmo". Antivírus como o Kaspersky podem estranhar um programa novo que usa a rede; se bloquear, libere o app nas configurações do antivírus. Quem não quiser instalar nada pode jogar pela versão no navegador.

## Aviso para quem mestra

Guarde bem o computador (ou o navegador) onde você criou a mesa: por enquanto, é ele que prova que a mesa é sua. O código de recuperação devolve só o lugar de jogadores. Se esse aparelho se perder, ou se os dados do app ou do navegador forem apagados, ninguém consegue devolver o seu lugar de mestre. Isso muda quando entrarem as contas de usuário (Fase 3.1).
