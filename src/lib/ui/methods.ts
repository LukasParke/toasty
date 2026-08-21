import type { HttpMethod } from "$lib/model/types"

/** Shared HTTP method badge styling — full-color, AA-contrast text in both themes. */
export const METHOD_BADGE: Record<HttpMethod, string> = {
	get: "text-emerald-700 dark:text-emerald-400 bg-emerald-600/10 border-emerald-600/30",
	post: "text-sky-700 dark:text-sky-400 bg-sky-600/10 border-sky-600/30",
	put: "text-amber-700 dark:text-amber-400 bg-amber-600/10 border-amber-600/30",
	patch: "text-violet-700 dark:text-violet-400 bg-violet-600/10 border-violet-600/30",
	delete: "text-red-700 dark:text-red-400 bg-red-600/10 border-red-600/30",
	head: "text-teal-700 dark:text-teal-400 bg-teal-600/10 border-teal-600/30",
	options: "text-cyan-700 dark:text-cyan-400 bg-cyan-600/10 border-cyan-600/30",
	trace: "text-fuchsia-700 dark:text-fuchsia-400 bg-fuchsia-600/10 border-fuchsia-600/30",
}

/** Short uppercase label used inside badges. */
export function methodLabel(method: HttpMethod): string {
	return method.toUpperCase()
}
