import { platform } from "@/platform";

/** D-20: the link opens the web version on S2 with the code filled in. */
export function inviteLink(code: string): string {
	return `${platform.webBaseUrl()}/#/entrar/${code}`;
}
