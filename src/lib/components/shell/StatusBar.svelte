<script lang="ts">
	import { ws } from '$lib/model/workspace.svelte'
	import { validateWorkspace } from '$lib/openapi/validate'
	import type { ContentState } from '$lib/model/types'
	import XCircle from 'lucide-svelte/icons/circle-x'
import AlertTriangle from 'lucide-svelte/icons/triangle-alert'
import CheckCircle2 from 'lucide-svelte/icons/circle-check'
import Undo2 from 'lucide-svelte/icons/undo-2'
import Redo2 from 'lucide-svelte/icons/redo-2'
import Flame from 'lucide-svelte/icons/flame'
	import IssuesPanel from './IssuesPanel.svelte'

	let issuesOpen = $state(false)


	const content = $derived(
		$state.snapshot({
			documents: ws.documents,
			components: ws.components,
			paths: ws.paths,
			operations: ws.operations,
			parameters: ws.parameters,
		}) as ContentState,
	)
	const issues = $derived(validateWorkspace(content))
	const errors = $derived(issues.filter((issue) => issue.severity === 'error'))
	const warnings = $derived(issues.filter((issue) => issue.severity === 'warning'))

	const toastStatus = $derived.by(() => {
		if (errors.length > 0) return { label: 'burnt!', cls: 'bg-destructive/15 text-destructive hover:bg-destructive/25', icon: 'burnt' }
		if (warnings.length > 0) return { label: `under-toasted · ${warnings.length}`, cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25', icon: 'warn' }
		return { label: 'perfectly toasted', cls: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20', icon: 'ok' }
	})
</script>

<footer class="relative flex h-7 shrink-0 items-center gap-3 border-t border-border bg-card px-3 text-[11px] text-muted-foreground">
	<span>{Object.keys(content.paths).length} paths</span>
	<span>{Object.keys(content.operations).length} operations</span>
	<span>{Object.keys(content.components).length} schemas</span>
	<span>{Object.keys(content.parameters).length} parameters</span>

	<button
	
		type="button"
		class="ml-auto flex items-center gap-1 rounded px-1.5 py-0.5 font-medium {toastStatus.cls}"
		onclick={(event) => { event.stopPropagation(); issuesOpen = !issuesOpen }}
		aria-expanded={issuesOpen}
		aria-haspopup="dialog"
		title="Show validation issues"
	>
		{#if toastStatus.icon === 'burnt'}
			<XCircle class="h-3 w-3" aria-hidden="true" />
			<span>{errors.length} burnt! {warnings.length > 0 ? `· ${warnings.length} under-toasted` : ''}</span>
		{:else if toastStatus.icon === 'warn'}
			<AlertTriangle class="h-3 w-3" aria-hidden="true" />
			<span>under-toasted · {warnings.length}</span>
		{:else}
			<CheckCircle2 class="h-3 w-3" aria-hidden="true" />
			<span>perfectly toasted</span>
		{/if}
	</button>

	{#if ws.undoLabel}
		<button type="button" class="flex items-center gap-1 hover:text-foreground" onclick={() => ws.undo()} title={`Undo: ${ws.undoLabel ?? ''}`}>
			<Undo2 class="h-3 w-3" aria-hidden="true" />
			<span class="max-w-40 truncate">{ws.undoLabel}</span>
		</button>
	{/if}
	{#if ws.redoLabel}
		<button type="button" class="flex items-center gap-1 hover:text-foreground" onclick={() => ws.redo()} title={`Redo: ${ws.redoLabel ?? ''}`}>
			<Redo2 class="h-3 w-3" aria-hidden="true" />
			<span class="max-w-40 truncate">{ws.redoLabel}</span>
		</button>
	{/if}

	<span
		class="flex items-center gap-1 {ws.dirty ? 'text-primary' : 'text-emerald-500'}"
		title={ws.dirty ? 'Unsaved changes — still toasting' : 'All changes saved — crispy'}
	>
		{#if ws.dirty}
			<Flame class="h-3 w-3 animate-pulse" aria-hidden="true" />
			<span class="sr-only">Unsaved changes</span>
		{:else}
			<CheckCircle2 class="h-3 w-3" aria-hidden="true" />
			<span class="sr-only">Saved</span>
		{/if}
	</span>
</footer>

{#if issuesOpen}
	<IssuesPanel issues={issues} onClose={() => (issuesOpen = false)} />
{/if}
