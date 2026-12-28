import { isTextBlock, type Block } from "@rpg/core";

/**
 * What "Copiar texto" puts on the clipboard (Phase 2.1 UI-SPEC "Opções da mensagem"): the text of
 * a message of one block as it is; of several, one per paragraph, the speeches between curly
 * quotes, as the feed shows them.
 */
export function copyTextOf(blocks: readonly Block[]): string {
	const texts = blocks.filter(isTextBlock);
	const quoted = texts.length > 1;
	return texts
		.map((block) => (quoted && block.type === "speech" ? `“${block.text}”` : block.text))
		.join("\n\n");
}
