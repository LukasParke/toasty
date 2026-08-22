<script lang="ts">
	import { fly } from 'svelte/transition'
	import XCircle from 'lucide-svelte/icons/circle-x'
import AlertTriangle from 'lucide-svelte/icons/triangle-alert'
import CheckCircle2 from 'lucide-svelte/icons/circle-check'
import X from 'lucide-svelte/icons/x'
	import { ws } from '$lib/model/workspace.svelte'
	import type { ValidationIssue } from '$lib/model/types'

	let { issues, onClose }: { issues: ValidationIssue[]; onClose: () => void } = $props()

	let panel: HTMLDivElement

	function handleWindowClick(event: MouseEvent) {
		if (panel?.contains(event.target as Node)) return
		onClose()
	}

	function jump(issue: ValidationIssue) {
		if (issue.entityId) ws.openEntity(issue.entityId)
		else if (issue.documentId) ws.openEntity(issue.documentId)
		onClose()
	}
</script>

<svelte:window onclick={handleWindowClick} onkeydown={(e) => e.key === 'Escape' && onClose()} />

<div
	bind:this={panel}
	class="absolute bottom-9 right-3 z-40 max-h-96 w-[480px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-xl"
	transition:fly={{ y: 8, duration: 120 }}
	role="dialog"
	aria-label="Validation issues"
>
	<div class="flex items-center justify-between border-b border-border px-3 py-2">
		<p class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
			{issues.length === 0 ? 'Nothing burning' : 'The toast report'}
		</p>
		<button type="button" class="rounded p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground" onclick={onClose} aria-label="Close issues panel">
			<X class="h-3.5 w-3.5" aria-hidden="true" />
		</button>
	</div>
	<div class="max-h-80 overflow-y-auto py-1">
		{#each issues as issue, index (index)}
			<button
				type="button"
				class="flex w-full items-start gap-2 px-3 py-1.5 text-left text-xs hover:bg-accent/60 {issue.entityId || issue.documentId ? 'cursor-pointer' : 'cursor-default'}"
				onclick={() => jump(issue)}
				disabled={!issue.entityId && !issue.documentId}
			>
				{#if issue.severity === 'error'}
					<XCircle class="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" aria-hidden="true" />
				{:else}
					<AlertTriangle class="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
				{/if}
				<span class="min-w-0 flex-1">{issue.message}</span>
				{#if issue.entityId || issue.documentId}
					<span class="shrink-0 text-[10px] uppercase text-muted-foreground">jump →</span>
				{/if}
			</button>
		{:else}
			<p class="flex items-center gap-2 px-3 py-4 text-sm text-muted-foreground">
				<CheckCircle2 class="h-4 w-4 text-emerald-500" aria-hidden="true" />
				Perfectly toasted. Zero issues, all crunch.
			</p>
		{/each}
	</div>
</div>
