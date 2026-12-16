import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

/**
 * PLAT-06 / D-10 / D-25 (research Pattern 7): visible text lives only in strings.ts, user text
 * never becomes HTML, and styling goes through classes and tokens. Built from core ESLint
 * selectors, no extra plugin.
 */
const appTextGuard = [
	"error",
	{
		selector: "JSXText[value=/[A-Za-zÀ-ÿ]/]",
		message: "Texto visível vem de strings.ts (PLAT-06).",
	},
	{
		selector: "JSXAttribute[name.name=/^(aria-label|title|placeholder|alt)$/] > Literal",
		message: "Texto de atributo visível vem de strings.ts (PLAT-06).",
	},
	{
		selector:
			"JSXAttribute[name.name=/^(aria-label|title|placeholder|alt)$/] > JSXExpressionContainer > Literal",
		message: "Texto de atributo visível vem de strings.ts (PLAT-06).",
	},
	{
		selector:
			"JSXAttribute[name.name=/^(aria-label|title|placeholder|alt)$/] > JSXExpressionContainer > TemplateLiteral",
		message: "Texto de atributo visível vem de strings.ts (PLAT-06).",
	},
	{
		selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
		message: "D-10: texto de usuário nunca vira HTML.",
	},
	{
		selector: "JSXAttribute[name.name='style']",
		message: "Sem style inline: use classes e tokens (D-25).",
	},
];

export default tseslint.config(
	{
		ignores: [
			"**/dist",
			"**/.wrangler",
			"**/node_modules",
			"apps/desktop/src-tauri/target",
			"apps/server/worker-configuration.d.ts",
		],
	},
	js.configs.recommended,
	tseslint.configs.recommended,
	{
		files: ["*.{js,mjs,ts}", "scripts/**/*.{js,mjs}", "**/vite.config.ts", "**/vitest.config.ts"],
		languageOptions: { globals: globals.node },
	},
	{
		files: ["apps/server/**/*.ts", "packages/core/**/*.ts"],
		languageOptions: { globals: globals.serviceworker },
	},
	{
		files: ["apps/desktop/src/**/*.{ts,tsx}"],
		languageOptions: { globals: globals.browser },
		extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
	},
	{
		// shadcn components export variants next to components; the guard below does not apply there.
		files: ["apps/desktop/src/components/ui/**/*.tsx"],
		rules: { "react-refresh/only-export-components": "off" },
	},
	{
		files: ["apps/desktop/src/**/*.tsx"],
		ignores: ["apps/desktop/src/components/ui/**"],
		rules: { "no-restricted-syntax": appTextGuard },
	},
);
