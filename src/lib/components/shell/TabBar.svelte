<script lang="ts">
	import { ws } from "$lib/model/workspace.svelte"

	function labelFor(id: string): string {
		if (ws.documents[id]) return ws.documents[id].name
		if (ws.components[id]) return ws.components[id].name
		if (ws.parameters[id]) return ws.parameters[id].name
		if (ws.paths[id]) return ws.paths[id].path
		if (ws.operations[id]) {
			const operation = ws.operations[id]
			const path = ws.paths[operation.pathId]
			return `${operation.method.toUpperCase()} ${path?.path ?? ""}`
		}
		return id
	}

	function kindOf(id: string): string {
		if (ws.documents[id]) return "doc"
		if (ws.components[id]) return "schema"
		if (ws.parameters[id]) return ws.parameters[id].in
		if (ws.paths[id]) return "path"
		if (ws.operations[id]) return ws.operations[id].method
		return ""
	}
</script>

<div class="flex h-9 shrink-0 items-stretch overflow-x-auto border-b border-border bg-card">
	{#each ws.openTabIds as tabId (tabId)}
		<div
			class="group flex shrink-0 items-center gap-1.5 border-r border-border px-3 text-xs {ws.selectedId === tabId ? 'bg-background text-foreground' : 'text-muted-foreground hover:bg-accent/50'}"
			class:border-b-2={true}
			class:border-primary={ws.selectedId === tabId}
			class:border-transparent={ws.selectedId !== tabId}
		>
			<button type="button" class="flex items-center gap-1.5 py-1.5" onclick={() => ws.openEntity(tabId)}>
				<span class="font-mono text-[10px] uppercase text-muted-foreground">{kindOf(tabId)}</span>
				<span class="max-w-40 truncate">{labelFor(tabId)}</span>
			</button>
			<button
				type="button"
				class="rounded px-1 text-[10px] text-muted-foreground opacity-0 hover:bg-accent hover:text-foreground group-hover:opacity-100"
				onclick={() => ws.closeTab(tabId)}
			>
				✕
			</button>
		</div>
	{/each}
</div>
