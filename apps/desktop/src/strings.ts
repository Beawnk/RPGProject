/**
 * PLAT-06 / Pattern 7: every text the person sees, in pt-BR, copied from 01-UI-SPEC.md.
 * Keys in English; interpolation through small functions. Never write visible text in JSX.
 */
export const strings = {
	app: {
		name: "Mesa de RPG",
	},
	identity: {
		nameLabel: "Seu nome",
		nameHelper: "É assim que o grupo vai ver você. Dá para mudar depois.",
		/** "Você vai entrar como **{nome}**." split around the bold name. */
		joiningAsBefore: "Você vai entrar como ",
		joiningAsAfter: ".",
	},
	create: {
		title: "Criar uma mesa",
		tableNameLabel: "Nome da mesa",
		tableNamePlaceholder: "Ex.: A Sala Escura",
		gmHelper: "Você será quem mestra esta mesa. Depois é só convidar o grupo.",
		submit: "Criar mesa",
		submitting: "Criando…",
	},
	table: {
		backToTables: "Minhas mesas",
		feedLabel: "Mensagens da mesa",
		openErrorTitle: "Não foi possível abrir a mesa",
		openErrorBody: "Verifique sua internet e tente de novo.",
		retry: "Tentar de novo",
		notFoundTitle: "Mesa não encontrada",
		notFoundBody: "Esta mesa não existe mais ou você não faz parte dela.",
	},
	feed: {
		created: (name: string) => `${name} criou a mesa.`,
		joined: (name: string) => `${name} entrou na mesa.`,
	},
} as const;
