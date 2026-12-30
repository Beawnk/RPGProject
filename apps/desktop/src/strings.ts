import { ERROR_CODES, type ErrorCode } from "@rpg/core";

/**
 * PLAT-06 / Pattern 7: every text the person sees, in pt-BR, copied from 01-UI-SPEC.md.
 * Keys in English; interpolation through small functions. Never write visible text in JSX.
 */
export const strings = {
	app: {
		name: "Mesa de RPG",
	},
	common: {
		close: "Fechar",
		back: "Voltar",
	},
	/** Phase 2.2 D-04: the "⋯" of every screen (accessible name and Tooltip) and its own item. */
	menu: {
		label: "Mais opções",
		ornaments: "Enfeites",
	},
	identity: {
		nameLabel: "Seu nome",
		nameHelper: "É assim que o grupo vai ver você. Dá para mudar depois.",
		/** "Você vai entrar como **{nome}**." split around the bold name. */
		joiningAsBefore: "Você vai entrar como ",
		joiningAsAfter: ".",
		changeName: "Trocar nome",
		/** "Você: **{nome}**" (S4 header) split before the bold name. */
		youBefore: "Você: ",
	},
	nameDialog: {
		title: "Seu nome",
		body: "Seu nome muda em todas as mesas, inclusive nas mensagens que você já mandou.",
		keep: "Manter nome atual",
		save: "Salvar nome",
		saving: "Salvando…",
		saveError: "Não foi possível salvar o nome. Tente de novo.",
	},
	start: {
		/** WR-58: while the first identity check is in flight (never a blank window). */
		connecting: "Conectando…",
	},
	welcome: {
		title: "Vamos jogar?",
		body: "Entre na mesa de um amigo com o código do convite ou crie a sua para mestrar.",
		joinTitle: "Entrar com código",
		joinDescription: "Recebeu um código ou link de convite? Comece por aqui.",
		createTitle: "Criar uma mesa",
		createDescription: "Você vai mestrar e convidar o grupo.",
	},
	tables: {
		title: "Minhas mesas",
		join: "Entrar com código",
		create: "Criar mesa",
		roleGm: "Mestre",
		rolePlayer: "Jogador",
		/** S4 aviso: the last table could not be reopened from the start (D-13). */
		lastTableGone: "A última mesa aberta não está mais disponível.",
		/** Phase 2 D-22: before + " A Sala Escura" (in a bdi, when the name is known) + after. */
		seatMovedBefore: "Seu lugar na mesa",
		seatMovedAfter: " foi para outro aparelho.",
		loadError: "Não foi possível carregar suas mesas.",
		retry: "Tentar de novo",
	},
	create: {
		title: "Criar uma mesa",
		tableNameLabel: "Nome da mesa",
		tableNamePlaceholder: "Ex.: A Sala Escura",
		gmHelper: "Você será quem mestra esta mesa. Depois é só convidar o grupo.",
		submit: "Criar mesa",
		submitting: "Criando…",
	},
	validation: {
		tableNameEmpty: "Dê um nome para a mesa.",
		displayNameEmpty: "Escreva um nome para o grupo reconhecer você.",
		inviteCodeFormat:
			"O código tem 6 letras e números, como K7M-3QX. Os códigos não usam 0, O, 1, I nem L.",
	},
	join: {
		title: "Entrar numa mesa",
		codeLabel: "Código do convite",
		codePlaceholder: "K7M-3QX",
		submit: "Entrar na mesa",
		submitting: "Entrando…",
		/** "**{mestre}** convidou você para a mesa **{mesa}**." split around the two bold names. */
		previewBefore: "",
		previewMiddle: " convidou você para a mesa ",
		previewAfter: ".",
		/** Phase 2 D-21: always below the code field, so nobody looks for another screen. */
		recoveryHint: "Recebeu um código de recuperação? Use este mesmo campo.",
		/** "Este código devolve o lugar de **{nome}** na mesa **{mesa}**." */
		recoveryBefore: "Este código devolve o lugar de ",
		recoveryMiddle: " na mesa ",
		recoveryAfter: ".",
		/** D-23: "Você volta a ser **{nome}**, […] depois (**{nome novo}**) sai da lista […]." */
		replacesBefore: "Você volta a ser ",
		replacesMiddle: ", com seu histórico. O lugar que você criou depois (",
		replacesAfter: ") sai da lista de participantes.",
		/** "Você vai voltar como **{nome}**." (a device that already has a name). */
		returningBefore: "Você vai voltar como ",
		returningAfter: ".",
		recover: "Recuperar meu lugar",
		recovering: "Recuperando…",
	},
	/** D3 Código de recuperação (ACCS-05). Sentences are split around the name, drawn in a bdi. */
	recovery: {
		/** The "⋯" of a player's row: accessible name and Tooltip, then its one item. */
		optionsLabel: (name: string) => `Opções de ${name}`,
		optionsTooltip: "Opções",
		open: "Gerar código de recuperação",
		titleBefore: "Código de recuperação de ",
		introBefore: "Use quando ",
		introMiddle:
			" trocar de computador ou perder o acesso. O código vale uma vez, por 24 horas, e só devolve o lugar de ",
		introAfter: " nesta mesa.",
		warningBefore: "No aparelho antigo, ",
		warningAfter: " perde o lugar nesta mesa.",
		generate: "Gerar código",
		generating: "Gerando…",
		codeLabel: "Código",
		copyCode: "Copiar código",
		/** "Copiar mensagem para {nome}": split for the button, whole for the fallback text's name. */
		copyMessageBefore: "Copiar mensagem para ",
		copyMessageName: (name: string) => `Copiar mensagem para ${name}`,
		/** Ready to paste in a private chat with that player (UI-SPEC). */
		message: (parts: {
			name: string;
			link: string;
			code: string;
			tableName: string;
			date: string;
			time: string;
		}) =>
			`${parts.name}, abre o app (ou ${parts.link}) e usa o código ${parts.code} em "Entrar com código". Ele devolve seu lugar na mesa "${parts.tableName}" e vale até ${parts.date} às ${parts.time}.`,
		validUntil: (date: string, time: string) => `Vale até ${date} às ${time}, uma vez só.`,
		cancel: "Cancelar código",
		/** "Cancelar o código de {nome}?" */
		cancelTitleBefore: "Cancelar o código de ",
		cancelTitleAfter: "?",
		/** "O código {código} para de funcionar na hora. {nome} continua na mesa no aparelho de agora." */
		cancelBodyBefore: (code: string) => `O código ${code} para de funcionar na hora. `,
		cancelBodyAfter: " continua na mesa no aparelho de agora.",
		keepCode: "Manter código",
		updateError: "Não foi possível atualizar o código. Tente de novo.",
		loadError: "Não foi possível carregar o código. Verifique sua internet e tente de novo.",
		retryLoad: "Tentar de novo",
	},
	invite: {
		open: "Convidar",
		title: "Convidar para a mesa",
		intro:
			"Gere um código para o grupo todo. Ele vale por 7 dias e você pode cancelar quando quiser.",
		generate: "Gerar convite",
		generating: "Gerando…",
		codeLabel: "Código",
		linkLabel: "Link",
		validUntil: (date: string, time: string) => `Vale até ${date} às ${time}.`,
		updateError: "Não foi possível atualizar o convite. Tente de novo.",
		loadError: "Não foi possível carregar o convite. Verifique sua internet e tente de novo.",
		retryLoad: "Tentar de novo",
		lastExpired: (date: string) => `O último convite venceu em ${date}.`,
		copyCode: "Copiar código",
		copyLink: "Copiar link",
		copyMessage: "Copiar mensagem de convite",
		copied: "Copiado!",
		copyFallback: "Não deu para copiar automaticamente. Selecione o texto e use Ctrl+C.",
		seats: (count: number, max: number) => `${count} de ${max} vagas de jogador ocupadas.`,
		seatsFull: "A mesa está cheia (6 de 6 jogadores). O convite não aceita mais ninguém.",
		/** Ready to paste in Discord or WhatsApp (UI-SPEC, approved 2026-12-15). */
		message: (parts: { tableName: string; link: string; code: string; date: string }) =>
			`Entra na minha mesa de RPG "${parts.tableName}"! Abre este link: ${parts.link} — ou, no app, usa o código ${parts.code}. Vale até ${parts.date}.`,
		regenerate: "Gerar código novo",
		regenerateConfirmTitle: "Gerar um código novo?",
		regenerateConfirmBody: (code: string) =>
			`O código ${code} para de funcionar e um novo é criado, válido por 7 dias. Quem já entrou continua na mesa.`,
		keepCode: "Manter código atual",
		revoke: "Revogar convite",
		revokeConfirmTitle: "Revogar o convite?",
		revokeConfirmBody: (code: string) =>
			`O código ${code} e o link param de funcionar na hora. Quem já entrou continua na mesa.`,
		keepInvite: "Manter convite",
	},
	table: {
		backToTables: "Minhas mesas",
		feedLabel: "Mensagens da mesa",
		openErrorTitle: "Não foi possível abrir a mesa",
		openErrorBody: "Verifique sua internet e tente de novo.",
		retry: "Tentar de novo",
		notFoundTitle: "Mesa não encontrada",
		notFoundBody: "Esta mesa não existe mais ou você não faz parte dela.",
		backToTablesLong: "Voltar para minhas mesas",
		/** Phase 2 D-22: before + " A Sala Escura" (in a bdi, when the name is known) + after. */
		seatMovedTitle: "Seu lugar foi para outro aparelho",
		seatMovedBefore: "Alguém usou um código de recuperação para levar seu lugar na mesa",
		seatMovedAfter: " para outro aparelho. Se não foi você, fale com quem mestra a mesa.",
	},
	connection: {
		reconnecting: "Conexão perdida. Tentando reconectar…",
		failed: "Não foi possível reconectar. Verifique sua internet.",
		retryNow: "Tentar agora",
		reconnected: "Conectado de novo.",
	},
	/** FEED-04: who receives a message, the same words in the story and in the Conversa. */
	whisper: {
		/** "Para: Marina e Bia" = prefix + names (each name is drawn in a bdi). */
		toPrefix: "Para: ",
		everyone: "Todos",
		/** In place of the names while everybody chosen left (never "Todos"). */
		chooseSomeone: "escolha alguém",
		/** "Para: Marina" + " +2" */
		more: (count: number) => ` +${count}`,
		/** Tooltip and accessible name of the button, with everybody listed. */
		buttonLabel: (names: string) => `Para quem vai a mensagem: ${names}`,
		backToEveryone: "Voltar para Todos",
		question: "Quem vê esta mensagem?",
		onlyFor: "Só para:",
		gmBadge: "Mestre",
		gmSeesAll: "O mestre vê todos os sussurros da mesa.",
		nobody: "Ainda não tem ninguém para receber um sussurro.",
		/** Line above the box (D-01: a player always reads that the GM sees it). */
		hintPlayer: "Sussurro: só os selecionados e o mestre veem.",
		hintOnlyGm: "Sussurro: só o mestre vê.",
		hintGm: "Sussurro: só os selecionados veem.",
		/** D-23: below the box while everybody chosen left, after their names (each in a bdi). */
		gone: (count: number) =>
			` ${count === 1 ? "não está" : "não estão"} mais na mesa. Escolha para quem vai o sussurro ou volte para Todos.`,
		/** The same in the answer to a whisper, whose "Para:" does not open. */
		goneInReply: (count: number) =>
			` ${count === 1 ? "não está" : "não estão"} mais na mesa. Para escrever para outra pessoa, cancele a resposta.`,
		/** The same name while the message answers a whisper: the button is locked and says why. */
		lockedLabel: (names: string) =>
			`Para quem vai a mensagem: ${names}. A resposta a um sussurro vai só para quem está nele.`,
		/** The line above the box in that case. */
		replyHintPlayer: "Resposta a um sussurro: só quem está nele e o mestre veem.",
		replyHintOnlyGm: "Resposta a um sussurro: só o mestre vê.",
		replyHintGm: "Resposta a um sussurro: só quem está nele vê.",
		/** With three people or more: "Resposta a um sussurro: só " + names + " veem." */
		replyHintFor: "Resposta a um sussurro: só ",
		replyHintSee: " veem.",
		/** Last item of that list of names, for a player (D-01). */
		theGm: "o mestre",
		sendLabel: "Enviar sussurro",
		/** "Seu sussurro para " + names */
		mine: "Seu sussurro para ",
		/** "Sussurro de " + author + " para " + "você e Bia" */
		from: "Sussurro de ",
		fromTo: " para ",
		you: "você",
		/** The GM's two tabs over the story (UI-SPEC "Abas História | Sussurros"). */
		storyTab: "História",
		whispersTab: "Sussurros",
		/** After the names of a whisper between players: "Lucas e Marina estão sussurrando". */
		whispering: " estão sussurrando",
		/** " (3)", only from two whispers on. */
		whisperingCount: (count: number) => ` (${count})`,
		view: "Ver",
		/** Accessible name of "Ver". `names` is the joined list. */
		viewLabel: (names: string) => `Ver sussurros de ${names}`,
		noneInChapter: "Nenhum sussurro nesta sessão.",
		/** The neutral pill of the tab: "1" to "9", then "9+". */
		unseenPill: (count: number) => (count > 9 ? "9+" : `${count}`),
		/** Accessible name of the tab while there is a pill. */
		unseenLabel: (count: number) =>
			count === 1 ? "Sussurros, 1 novo" : `Sussurros, ${count} novos`,
	},
	/** FEED-03: the chat outside the story. "OOC" shows only as a hint beside the name. */
	conversation: {
		/** Tab and header button: label plus hint, two strings because the styles differ. */
		label: "Conversa",
		hint: "(OOC)",
		/** Tooltip, and title of the Sheet. */
		name: "Conversa (OOC)",
		/** Tab and header button; `unread` is the text of the pill (null: none), so it says "9+" too. */
		accessibleName: (unread: string | null) =>
			unread === null
				? "Conversa (OOC)"
				: `Conversa (OOC), ${unread} ${unread === "1" ? "mensagem nova" : "mensagens novas"}`,
		listLabel: "Conversa da mesa",
		emptyTitle: "Conversa da mesa",
		emptyBody:
			"Aqui é a conversa fora da história: dúvidas de regra, combinados, horários. O que vai aqui não entra na história.",
		placeholder: "Escreva para a mesa…",
		boxLabel: "Mensagem na Conversa",
		sendLabel: "Enviar na Conversa",
	},
	participants: {
		title: "Participantes",
		/** Tab of the table column: "Participantes · 3" (how many are online). */
		tab: (online: number) => `Participantes · ${online}`,
		/** "2 de 3 online" */
		summary: (online: number, total: number) => `${online} de ${total} online`,
		/** Header button count: "1 online" / "2 online" (invariable). */
		onlineCount: (online: number) => `${online} online`,
		/** Accessible name of the header button (keeps the visible label inside it). */
		openLabel: (online: number) => `Participantes, ${online} online`,
		gmSection: "Mestre",
		/** "Jogadores (1)" */
		playersSection: (count: number) => `Jogadores (${count})`,
		you: " (você)",
		noPlayers: "Nenhum jogador ainda.",
		noPlayersGmHint: "Use Convidar, no menu ⋯ do canto de cima, para chamar o grupo.",
		/** Screen-reader text of a row: "Ana, jogador, offline". */
		rowLabel: (name: string, role: "gm" | "player", online: boolean) =>
			`${name}, ${role === "gm" ? "mestre" : "jogador"}, ${online ? "online" : "offline"}`,
	},
	feed: {
		/** The part after the name: "**{nome}** criou a mesa." (the name is drawn in a bdi). */
		created: " criou a mesa.",
		joined: " entrou na mesa.",
		recovered: " voltou à mesa em outro aparelho.",
		today: "Hoje",
		yesterday: "Ontem",
		narration: "Narração",
		action: "ação",
		speech: "fala",
		/** For screen readers, before each block of a message of two or more. */
		actionPrefix: "Ação:",
		speechPrefix: "Fala:",
		/** Author of an event whose seat is no longer in the seat list. */
		unknownAuthor: "Alguém",
		/** Next to the pencil on touch, where holding a message does not select its text. */
		copyText: "Copiar texto",
		copyTextFailed: "Erro. Tente novamente.",
		/** The same failure in the menu of a held message, for screen readers. */
		copyTextFailedAlert: "Erro ao copiar. Tente novamente.",
		/** The name of that menu, for screen readers. */
		messageOptions: "Opções da mensagem",
		/** The floating button of a list, in its faces (UI-SPEC "Botão flutuante da lista"). */
		newMessages: "Novas mensagens",
		goToEnd: "Ir para o fim",
		goingToEnd: "Indo para o fim…",
		goToEndFailed: "Erro. Tente novamente.",
		/** The same failure for screen readers, which do not see the button. */
		goToEndFailedAlert: "Erro ao ir para o fim. Tente novamente.",
		backToAnswer: "Voltar para a resposta",
		/** Phase 2 UI-SPEC "Estados vazios do feed do capítulo": a table with no session yet. */
		noChapterGmTitle: "A mesa está pronta",
		noChapterGmBody: "Convide o grupo e abra a Sessão 1 quando quiser começar a história.",
		inviteShortcut: "Convidar jogadores",
		noChapterPlayerTitle: "A história ainda não começou",
		noChapterPlayerBody:
			"Quando o mestre abrir a Sessão 1, a história aparece aqui. Enquanto isso, dá para conversar com o grupo na Conversa.",
		/** An open session with no message yet. */
		chapterOpenTitle: (n: number) => `A Sessão ${n} começou`,
		chapterOpenGmBody: "Escreva a primeira narração quando quiser.",
		chapterOpenPlayerBody:
			"Quando o mestre narrar, a história aparece aqui. Você já pode escrever o que sua personagem faz.",
		/** A closed session nobody wrote in, below its start and end lines. */
		chapterClosedEmpty: "Nenhuma mensagem nesta sessão.",
		/** Session lines (UI-SPEC "Início e fim no feed"); `when` is "12 de dezembro, 20:00". */
		chapterStarted: (n: number, when: string) => `Sessão ${n} começou · ${when}`,
		chapterClosed: (n: number, when: string) => `Sessão ${n} encerrada · ${when}`,
		/** The part after the GM's name. */
		chapterReopened: (when: string) => ` reabriu a sessão · ${when}`,
		/** The session chosen in the list could not be read. */
		loadErrorTitle: "Não foi possível carregar esta sessão",
		loadErrorBody: "Verifique sua internet e tente de novo.",
		retry: "Tentar de novo",
		/** UI-SPEC "Paginação". The two "Carregando" texts are for screen readers only. */
		loadingOlder: "Carregando mensagens anteriores…",
		loadingNewer: "Carregando mais mensagens…",
		olderError: "Não foi possível carregar as mensagens anteriores.",
		newerError: "Não foi possível carregar as próximas mensagens.",
	},
	/** Phase 2 D-15: the story footer while nobody can write in the session on screen. */
	storyNotice: {
		noChapterGm: "A história começa quando você abrir a Sessão 1.",
		noChapterPlayer:
			"A história começa quando o mestre abrir a Sessão 1. Enquanto isso, use a Conversa.",
		closedGm: (n: number) =>
			`A Sessão ${n} foi encerrada. Abra a próxima para o grupo voltar a escrever.`,
		closedPlayer: (n: number) =>
			`A Sessão ${n} foi encerrada. A história continua quando o mestre abrir a próxima. Enquanto isso, use a Conversa.`,
		/** Another session is open. */
		readingOld: (n: number) => `Você está lendo a Sessão ${n}, já encerrada.`,
	},
	chapters: {
		/** "Sessão 3" */
		name: (n: number) => `Sessão ${n}`,
		/** "Sessão 3: O porão" */
		nameWithTitle: (n: number, title: string) => `Sessão ${n}: ${title}`,
		/** "Abrir Sessão 1" (primary CTA of the phase). */
		open: (n: number) => `Abrir Sessão ${n}`,
		/** D4 Abrir a Sessão {n}: without a session open, then with one. */
		dialogTitle: (n: number) => `Abrir a Sessão ${n}`,
		titleLabel: "Título da sessão (opcional)",
		titlePlaceholder: "Ex.: O porão",
		titleHelper: (n: number) => `Aparece como “Sessão ${n}: O porão”. Dá para trocar depois.`,
		cancel: "Voltar",
		closingDialogTitle: (n: number) => `Abrir Sessão ${n}?`,
		/** `name` is "Sessão 3: O porão" (or "Sessão 3"). */
		closingWarning: (name: string) =>
			`A ${name} vai ser encerrada. Depois disso, ela não pode ser reaberta.`,
		stay: (n: number) => `Continuar na Sessão ${n}`,
		closeAndOpen: (n: number) => `Encerrar e abrir a Sessão ${n}`,
		opening: "Abrindo…",
		openError: "Não foi possível abrir a sessão. Tente de novo.",
		/** Item of the "⋯" menu, and its confirmation. */
		close: (n: number) => `Encerrar Sessão ${n}`,
		closeTitle: (n: number) => `Encerrar a Sessão ${n}?`,
		closeBody:
			"Ninguém escreve mais na história até você abrir a próxima sessão ou reabrir esta. A Conversa continua aberta.",
		keepOpen: "Continuar a sessão",
		confirmClose: "Encerrar sessão",
		reopen: (n: number) => `Reabrir Sessão ${n}`,
		goTo: (n: number) => `Ir para a Sessão ${n}`,
		/** The pencil of a row in the list, and its Tooltip. */
		editTitle: (n: number) => `Trocar título da Sessão ${n}`,
		editTitleTooltip: "Trocar título",
		/** Closing or reopening failed. */
		changeError: "Não foi possível mudar a sessão.",
		/** A player's button in the notice, and the message it sends to the Conversa in their name. */
		askNext: "Pedir a próxima sessão",
		askNextMessage: "Estou disponível para jogar. Mestre, pode abrir a próxima sessão?",
		askNextSending: "Enviando…",
		askNextSent: "Pedido enviado",
		askNextError: "Não foi possível enviar o pedido. Tente de novo.",
	},
	/** D5 Título da sessão (Phase 2 D-35). */
	chapterTitle: {
		dialogTitle: (n: number) => `Título da Sessão ${n}`,
		label: "Título",
		helper: (n: number) => `Deixe vazio para ficar só “Sessão ${n}”.`,
		keep: "Manter título",
		save: "Salvar título",
		saving: "Salvando…",
		saveError: "Não foi possível salvar o título. Tente de novo.",
	},
	/** The rail on the left edge and the list of sessions it opens (Phase 2 D-13). */
	chapterList: {
		/** Tooltip of the rail's button; its accessible name before the sessions are known. */
		title: "Sessões",
		/** Accessible name of the rail's button. `name` is "Sessão 3: O porão". */
		reading: (name: string, open: boolean) =>
			`Sessões. Você está lendo a ${name}, ${open ? "aberta" : "encerrada"}`,
		readingNone: "Sessões. Nenhuma sessão ainda",
		label: "Sessões da mesa",
		openBadge: "aberta",
		empty: "Nenhuma sessão ainda.",
		loadError: "Não foi possível carregar as sessões.",
		retry: "Tentar de novo",
		/** Dates of a session; each date is already "12 de dezembro". */
		openSince: (date: string) => `aberta desde ${date}`,
		range: (from: string, to: string) => `${from} a ${to}`,
	},
	composer: {
		action: "Ação",
		speech: "Fala",
		/** The "+" of the composer (Phase 2.1 UI-SPEC, 'O "+"'). */
		addLabel: "Adicionar ação ou fala",
		/** A player's helper while there is one block. */
		addHelper: "Use + para adicionar outra ação ou fala.",
		speechAddHelper: "Escreva sem aspas. Use + para adicionar outra ação ou fala.",
		blockLimit: "Uma mensagem pode ter no máximo 10 blocos.",
		blocksGroup: "Blocos da mensagem",
		/** "Ação, bloco 1 de 3": the name of a box, when there are two or more. */
		blockName: (name: string, n: number, total: number) => `${name}, bloco ${n} de ${total}`,
		/** "Ação. Trocar para fala" (with two or more, `name` is the block name). */
		swapLabel: (name: string, other: string) => `${name}. Trocar para ${other.toLowerCase()}`,
		swapTooltip: (other: string) => `Trocar para ${other}`,
		/** "Mover ação para cima, bloco 2 de 3" */
		moveUpLabel: (name: string, n: number, total: number) =>
			`Mover ${name.toLowerCase()} para cima, bloco ${n} de ${total}`,
		moveUpTooltip: "Mover para cima",
		removeLabel: (name: string, n: number, total: number) =>
			`Remover ${name.toLowerCase()}, bloco ${n} de ${total}`,
		removeTooltip: "Remover",
		/** "Fala removida." */
		removed: (name: string) => `${name} removida.`,
		undo: "Desfazer",
		undoLabel: "Desfazer remoção",
		/** For screen readers, after a block moved up. */
		moved: (n: number, total: number) => `Bloco movido para a posição ${n} de ${total}.`,
		actionPlaceholder: "O que sua personagem faz?",
		speechPlaceholder: "O que sua personagem diz?",
		gmLabel: "Narração",
		gmHelper: "Narre a cena. Fala de NPC vai dentro do texto.",
		gmPlaceholder: "Narre o que acontece…",
		keyHint: "Enter envia · Shift+Enter pula linha",
		/** In its place with a touch pointer: the keyboard of a phone has no use for the other. */
		touchHint: "Segure uma mensagem para responder.",
		offlineHint: "Sem conexão. Seu texto fica guardado aqui.",
		connecting: "Conectando…",
		send: "Enviar",
		sendLabel: "Enviar mensagem",
		sending: "Enviando…",
		sendError: "Não foi possível enviar.",
		retry: "Tentar novamente",
		/** "6.512 / 8.000" (numbers already formatted in pt-BR). */
		counter: (count: string, max: string) => `${count} / ${max}`,
		/** "8.100 / 8.000 · 100 acima do limite" */
		counterOver: (count: string, max: string, excess: string) =>
			`${count} / ${max} · ${excess} acima do limite`,
	},
	/** FEED-11: answering one message, the same words in the story and in the Conversa. */
	reply: {
		/** The first action of a message, and its Tooltip. */
		button: (name: string) => `Responder a ${name}`,
		buttonMine: "Responder à sua mensagem",
		buttonTooltip: "Responder",
		/** "Respondendo a **{nome}**": the name is drawn in a bdi, and the excerpt comes after it. */
		band: "Respondendo a ",
		bandMine: "Respondendo à sua mensagem",
		cancel: "Cancelar resposta",
		/** The name in the quote of my own message. */
		citationMine: "Você",
		/** What a screen reader hears in place of the quote. */
		citationLabel: (name: string, excerpt: string) => `Em resposta a ${name}: ${excerpt}`,
		citationLabelMine: (excerpt: string) => `Em resposta a você: ${excerpt}`,
		/** Where the quote is a button: one of the two above, and what a click does. */
		citationJumpLabel: (label: string) => `${label}. Ir para a mensagem`,
		citationTooltip: "Ir para a mensagem",
		/** While the original is looked for: only for screen readers, who do not see the dots. */
		searching: "Procurando a mensagem…",
		/** Any reason has this one sentence: nobody learns whether the message exists. */
		jumpFailed: "Não foi possível abrir a mensagem original.",
		/** "Agora " + names (each in a bdi) + " vai receber o que você já escreveu." */
		newReaders: "Agora ",
		willReceive: (count: number) =>
			` ${count === 1 ? "vai" : "vão"} receber o que você já escreveu.`,
		/** The message can no longer be answered, for any reason: the server gives only one. */
		unavailable:
			"Esta mensagem não aceita mais resposta. Cancele a resposta para enviar só o texto.",
	},
	/** FEED-05, Phase 2 D-09 to D-12: the author changes the text of a message, in its place. */
	edit: {
		/** The pencil of my messages, and its Tooltip. */
		button: "Editar mensagem",
		buttonTooltip: "Editar",
		boxLabel: "Texto da mensagem",
		/** A message of two or more blocks has one box for each, and these name them. */
		groupLabel: "Editar mensagem",
		actionBoxLabel: (n: number, total: number) => `Texto da ação, bloco ${n} de ${total}`,
		speechBoxLabel: (n: number, total: number) => `Texto da fala, bloco ${n} de ${total}`,
		keyHint: "Enter salva · Esc descarta",
		/** Below the box, instead of a dead button with no reason. */
		empty: "A mensagem não pode ficar vazia. Para desistir, use Descartar edição.",
		/** The same, for one box of several. */
		emptyBlock: "Nenhum bloco pode ficar vazio. Para desistir, use Descartar edição.",
		discard: "Descartar edição",
		/** In place of the other two, once the session closed and the text is only there to copy. */
		close: "Fechar edição",
		save: "Salvar edição",
		saving: "Salvando…",
		saveError: "Não foi possível salvar a edição.",
		/** After the time of a message whose text changed, for everybody who received it. */
		mark: "editada",
		markLabel: "Mensagem editada. Ver versões",
		/** `when` is "15 de dezembro de 2026, 14:32". */
		markTooltip: (when: string) => `Editada em ${when}`,
	},
	/** D6 Versões da mensagem (Phase 2 D-10). Each `when` is "15 de dezembro de 2026, 14:32". */
	versions: {
		/** Only for screen readers: the dialog has no visible title. */
		title: "Versões da mensagem",
		audience: "Todo mundo que recebeu esta mensagem pode ver as versões anteriores.",
		close: "Fechar versões",
		loading: "Carregando as versões…",
		loadError: "Não foi possível carregar as versões. Tente de novo.",
		retry: "Tentar de novo",
		current: (when: string) => `Versão atual · ${when}`,
		earlier: (when: string) => `Versão de ${when}`,
		original: (when: string) => `Original · ${when}`,
	},
} as const;

/** Copy for every failure that has no answer from the server, and for `internal`. */
export const networkError = "Sem conexão com o servidor. Verifique sua internet e tente de novo.";

export interface ErrorContext {
	/** Invite code as the person typed it, e.g. "K7M-3QX". */
	code?: string;
	tableName?: string;
	/** Already formatted in pt-BR (Intl.DateTimeFormat). */
	date?: string;
}

const askNewCode = "Peça um código novo para quem mestra a mesa.";
const codeAlphabetHint = "Confira se digitou certo: os códigos não usam 0, O, 1, I nem L.";

/** "A mesa" + " A Sala Escura" when the name is known, so a missing value leaves no gap. */
function withName(prefix: string, name: string | undefined): string {
	return name ? `${prefix} ${name}` : prefix;
}

/**
 * PLAT-06: the server speaks only ErrorCode; this map is the only place that turns a code into
 * text. Record<ErrorCode, ...> makes a missing translation a compile error.
 */
export const errorText: Record<ErrorCode, (ctx?: ErrorContext) => string> = {
	invite_expired: (ctx) =>
		`${ctx?.date ? `Este convite venceu em ${ctx.date}` : "Este convite venceu"}. ${askNewCode}`,
	invite_revoked: () => `Este convite foi cancelado. ${askNewCode}`,
	table_full: (ctx) =>
		`${withName("A mesa", ctx?.tableName)} já está cheia (6 jogadores). Fale com quem mestra a mesa.`,
	recovery_expired: () =>
		"Este código de recuperação venceu. Peça um novo para quem mestra a mesa.",
	recovery_used: () =>
		"Este código de recuperação já foi usado. Se não foi você, fale com quem mestra a mesa.",
	recovery_revoked: () =>
		"Este código de recuperação foi cancelado. Peça um novo para quem mestra a mesa.",
	seat_moved: (ctx) =>
		withName(strings.table.seatMovedBefore, ctx?.tableName) + strings.table.seatMovedAfter,
	invite_not_found: (ctx) =>
		`${withName("Não encontramos uma mesa com o código", ctx?.code)}. ${codeAlphabetHint}`,
	not_member: () => "Esta mesa não existe mais ou você não faz parte dela.",
	table_not_found: () => "Esta mesa não existe mais ou você não faz parte dela.",
	invalid_input: () => "Algo no formulário não está certo. Confira e tente de novo.",
	unauthorized: () =>
		"Este aparelho não foi reconhecido. Entre de novo na mesa com o código do convite.",
	forbidden: () => "Você não pode fazer isso nesta mesa.",
	rate_limited: () => "Muitas tentativas seguidas. Espere um minuto e tente de novo.",
	ticket_invalid: () => networkError,
	no_open_chapter: () =>
		"Nenhuma sessão está aberta agora. A história continua quando o mestre abrir a próxima.",
	chapter_not_reopenable: () => strings.chapters.changeError,
	not_author: () => "Só quem escreveu a mensagem pode editar.",
	chapter_closed: () => "A sessão foi encerrada e a mensagem não pode mais ser editada.",
	reply_unavailable: () => strings.reply.unavailable,
	not_found: () => networkError,
	internal: () => networkError,
};

function isErrorCode(value: unknown): value is ErrorCode {
	return typeof value === "string" && (ERROR_CODES as readonly string[]).includes(value);
}

/**
 * pt-BR text for any thrown value: ApiError, or the serialized error that RTK's unwrap()
 * throws (it keeps `code`). Anything without a known code reads as "no connection".
 */
export function messageForError(error: unknown, ctx?: ErrorContext): string {
	const code =
		typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
	return isErrorCode(code) ? errorText[code](ctx) : networkError;
}
