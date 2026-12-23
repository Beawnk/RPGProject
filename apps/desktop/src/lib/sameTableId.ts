/** Table ids are compared without case: a link may bring one in capitals, the server's are lower. */
export function sameTableId(a: string, b: string): boolean {
	return a.toLowerCase() === b.toLowerCase();
}
