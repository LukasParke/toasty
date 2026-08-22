<script lang="ts">
	import { ws } from '$lib/model/workspace.svelte'
	import { fuzzyFilter } from '$lib/utils/fuzzy'
	import { METHOD_BADGE } from '$lib/ui/methods'
	import Plus from 'lucide-svelte/icons/plus'
import FilePlus2 from 'lucide-svelte/icons/file-plus'
	import type { HttpMethod, PathEntity } from '$lib/model/types'
	import VirtualList from '$lib/components/common/VirtualList.svelte'

	const inputCls = 'h-7 w-full rounded border border-input bg-background px-2 text-xs outline-none'

	let query = $state('')
	let addingPath = $state(false)
	let newPath = $state('')
	let addingSchema = $state(false)
	let newSchemaName = $state('')

	const activeDocId = $derived(ws.activeDocId || Object.keys(ws.documents)[0] || '')

	const docPaths = $derived(
		Object.values(ws.paths)
			.filter((path) => path.documentId === activeDocId)
			.sort((a, b) => a.path.localeCompare(b.path)),
	)
	const docComponents = $derived(
		Object.values(ws.components)
			.filter((component) => component.documentId === activeDocId)
			.sort((a, b) => a.name.localeCompare(b.name)),
	)
	const docParameters = $derived(
		Object.values(ws.parameters)
			.filter((parameter) => parameter.documentId === activeDocId)
			.sort((a, b) => a.name.localeCompare(b.name)),
	)

	const filteredPaths = $derived(fuzzyFilter(docPaths, query, (path) => path.path))
	const filteredComponents = $derived(fuzzyFilter(docComponents, query, (component) => component.name))
	const filteredParameters = $derived(fuzzyFilter(docParameters, query, (parameter) => `${parameter.name} ${parameter.in}`))

	function createDocument() {
		let index = Object.keys(ws.documents).length + 1
		while (Object.values(ws.documents).some((document) => document.name === `api-${index}.yaml`)) index += 1
		const id = ws.createDocument(`api-${index}.yaml`)
		ws.flush()
		ws.openEntity(id)
	}

	function commitNewPath() {
		const trimmed = newPath.trim()
		if (!trimmed || !activeDocId) return
		const id = ws.addPath(activeDocId, trimmed.startsWith('/') ? trimmed : `/${trimmed}`)
		ws.flush()
		ws.openEntity(id)
		addingPath = false
		newPath = ''
	}

	function commitNewSchema() {
		const trimmed = newSchemaName.trim()
		if (!trimmed || !activeDocId) return
		const id = ws.addComponent(activeDocId, trimmed, { kind: 'object', properties: [] })
		ws.flush()
		ws.openEntity(id)
		addingSchema = false
		newSchemaName = ''
	}

	function handleKeydown(event: KeyboardEvent, commit: () => void) {
		if (event.key === 'Enter') {
			event.preventDefault()
			commit()
		}
		if (event.key === 'Escape') {
			addingPath = false
			addingSchema = false
		}
	}
</script>

<aside class="flex h-full w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar">
	<!-- documents -->
	<div class="border-b border-border px-3 py-2.5">
		<div class="mb-1.5 flex items-center justify-between">
			<span class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Documents</span>
			<button
				type="button"
				class="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
				title="New document"
				aria-label="New document"
				onclick={createDocument}
			>
				<FilePlus2 class="h-3.5 w-3.5" aria-hidden="true" />
			</button>
		</div>
		<div class="space-y-0.5">
			{#each Object.values(ws.documents) as document (document.id)}
				<button
					type="button"
					class="flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-xs {document.id === activeDocId ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:bg-accent/60'}"
					onclick={() => ws.openEntity(document.id)}
				>
					<span class="truncate font-mono">{document.name}</span>
					{#if document.id === activeDocId}
						<span class="ml-auto shrink-0 text-[10px] uppercase text-muted-foreground">{document.openApiVersion}</span>
					{/if}
				</button>
			{/each}
		</div>
	</div>

	<!-- search -->
	<div class="border-b border-border px-3 py-2">
		<input class={inputCls} placeholder="Filter…" bind:value={query} aria-label="Filter sidebar" />
	</div>

	<!-- tree -->
	<div class="flex-1 overflow-y-auto px-1.5 py-2">
		<!-- paths -->
		<div class="mb-3">
			<div class="flex items-center justify-between px-1.5 pb-1">
				<span class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Paths · {filteredPaths.length}</span>
				<button
					type="button"
					class="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
					title="Add path"
					aria-label="Add path"
					onclick={() => (addingPath = true)}
				>
					<Plus class="h-3.5 w-3.5" aria-hidden="true" />
				</button>
			</div>
			{#if addingPath}
				<div class="px-1.5 pb-1.5">
					<input class={inputCls} placeholder="/resource/{'{'}id{'}'}" bind:value={newPath} onkeydown={(event) => handleKeydown(event, commitNewPath)} aria-label="New path" />
				</div>
			{/if}
			{#if filteredPaths.length > 80}
				<VirtualList items={filteredPaths} class="max-h-96">
					{#snippet row(path: PathEntity)}
						<button
							type="button"
							class="flex h-full w-full items-center gap-1 rounded px-1.5 text-left font-mono text-xs {ws.selectedId === path.id ? 'bg-accent text-accent-foreground' : 'text-foreground/80 hover:bg-accent/60'}"
							onclick={() => ws.openEntity(path.id)}
						>
							<span class="truncate">{path.path}</span>
							<span class="ml-auto flex shrink-0 gap-0.5">
								{#each (Object.keys(path.operationIds) as HttpMethod[]) as method (method)}
									<span class="rounded border px-1 font-mono text-[8px] {METHOD_BADGE[method]}">{method.slice(0, 3)}</span>
								{/each}
							</span>
						</button>
					{/snippet}
				</VirtualList>
			{:else}
				<div class="space-y-px">
					{#each filteredPaths as path (path.id)}
						<button
							type="button"
							class="flex w-full items-center gap-1 rounded px-1.5 py-1 text-left font-mono text-xs {ws.selectedId === path.id ? 'bg-accent text-accent-foreground' : 'text-foreground/80 hover:bg-accent/60'}"
							onclick={() => ws.openEntity(path.id)}
						>
							<span class="truncate">{path.path}</span>
							<span class="ml-auto flex shrink-0 gap-0.5">
								{#each (Object.keys(path.operationIds) as HttpMethod[]) as method (method)}
									<span class="rounded border px-1 font-mono text-[8px] {METHOD_BADGE[method]}">{method.slice(0, 3)}</span>
								{/each}
							</span>
						</button>
					{/each}
				</div>
			{/if}
		</div>

		<!-- schemas -->
		<div class="mb-3">
			<div class="flex items-center justify-between px-1.5 pb-1">
				<span class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Schemas · {filteredComponents.length}</span>
				<button
					type="button"
					class="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
					title="Add schema"
					aria-label="Add schema"
					onclick={() => (addingSchema = true)}
				>
					<Plus class="h-3.5 w-3.5" aria-hidden="true" />
				</button>
			</div>
			{#if addingSchema}
				<div class="px-1.5 pb-1.5">
					<input class={inputCls} placeholder="SchemaName" bind:value={newSchemaName} onkeydown={(event) => handleKeydown(event, commitNewSchema)} aria-label="New schema name" />
				</div>
			{/if}
			<div class="space-y-px" role="list" aria-label="Schemas">
				{#each filteredComponents as component (component.id)}
					<div
						role="listitem"
					class="flex w-full items-center rounded px-1.5 py-1 text-left text-xs {ws.selectedId === component.id ? 'bg-accent text-accent-foreground' : 'text-foreground/80 hover:bg-accent/60'}"
						draggable="true"
						ondragstart={(event) => event.dataTransfer?.setData('application/x-toasty-entity', component.id)}
					>
						<button type="button" class="min-w-0 flex-1 truncate text-left font-mono" onclick={() => ws.openEntity(component.id)}>
							{component.name}
						</button>
					</div>
				{/each}
			</div>
		</div>

		<!-- parameters -->
		<div class="mb-3">
			<div class="px-1.5 pb-1">
				<span class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Parameters · {filteredParameters.length}</span>
			</div>
			<div class="space-y-px" role="list" aria-label="Parameters">
				{#each filteredParameters as parameter (parameter.id)}
					<div
						role="listitem"
					class="flex w-full items-center rounded px-1.5 py-1 text-left text-xs {ws.selectedId === parameter.id ? 'bg-accent text-accent-foreground' : 'text-foreground/80 hover:bg-accent/60'}"
						draggable="true"
						ondragstart={(event) => event.dataTransfer?.setData('application/x-toasty-entity', parameter.id)}
					>
						<button type="button" class="min-w-0 flex-1 truncate text-left font-mono" onclick={() => ws.openEntity(parameter.id)}>
							{parameter.name}
						</button>
						<span class="shrink-0 text-[9px] uppercase text-muted-foreground">{parameter.in}</span>
					</div>
				{/each}
			</div>
		</div>
	</div>
</aside>
