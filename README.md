# Mesa de RPG

Uma mesa virtual de RPG para jogar com amigos, ao vivo, cada um no seu computador. O mestre cria uma mesa, manda um código (ou link) de convite, e os jogadores entram só com um nome, sem cadastro nem senha. Na mesa, o mestre narra e os jogadores respondem com ações e falas, e tudo aparece na hora para todo mundo, junto com a lista de quem está com a mesa aberta. Funciona como app de Windows (Tauri) e também direto no navegador, os dois falando com o mesmo servidor.

O público principal são grupos em que a maioria nunca jogou RPG: toda a interface é em português e foi pensada para quem não conhece notação de dados nem regras.

**Versão no ar (navegador):** https://rpgmesa.bsineleck.workers.dev

## Status

**Fase 2 em fechamento: feed completo e segredos por assento.** A Fase 1 (mesa ao vivo) está pronta: criar uma mesa, convidar por código ou link, entrar sem cadastro, trocar narração, ações e falas ao vivo e ver quem está online. A Fase 2, ainda não publicada na versão no ar, traz:

- sussurros: o servidor manda cada mensagem só para quem pode ver;
- a Conversa, para falar fora da história, com aviso do que ainda não foi lido;
- a história dividida em sessões, que dá para reler desde o começo;
- edição da própria mensagem, com as versões anteriores à vista de quem a recebeu;
- nada perdido quando a internet cai: ao voltar, o app busca o que faltou;
- código de recuperação, para um jogador voltar ao próprio lugar em outro aparelho.

Nas próximas fases entram: dados rolados pelo servidor (que ninguém consegue forjar), contas de usuário, fichas por sistema de RPG, jogo assíncrono com avisos e, no v2, uma IA que pode mestrar.

## Prints

> Os prints entram aqui assim que forem capturados (pasta `docs/prints/`):
>
> - `docs/prints/inicio.png`: primeira abertura, escolhendo o nome
> - `docs/prints/convite.png`: o mestre gerando o código de convite
> - `docs/prints/mesa.png`: a mesa com narração, ação e fala
> - `docs/prints/participantes.png`: a lista de quem está online

## Stack

| Parte                 | Tecnologia                                                                                |
| --------------------- | ----------------------------------------------------------------------------------------- |
| App (cliente)         | React 19, Redux Toolkit, React Router, TypeScript, Tailwind CSS 4                         |
| App de Windows        | Tauri 2 (Rust + WebView2), instalador NSIS gerado no GitHub Actions                       |
| Servidor              | Cloudflare Workers + Durable Objects com SQLite (um objeto por mesa), Hono                |
| Tempo real            | WebSocket com a Hibernation API (conexão parada não custa nada)                           |
| Regras compartilhadas | Pacote `packages/core` em TypeScript puro, com validação em Zod                           |
| Testes                | Vitest (inclusive testes com Durable Objects e WebSockets reais no runtime da Cloudflare) |

## Estrutura

```
packages/core   regras e protocolo puros (sem framework), usados pelo app e pelo servidor
apps/server     o Worker: rotas HTTP, a mesa (Durable Object) e o diretório de aparelhos e convites
apps/desktop    o app React (SPA), também empacotado pelo Tauri em src-tauri/
scripts/        verificação de versões, teste de fumaça e o executor do servidor local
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

Teste de fumaça ponta a ponta (dois aparelhos, uma mesa, convite, mensagens ao vivo e presença), contra qualquer servidor:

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
