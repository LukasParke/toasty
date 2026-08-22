<script lang="ts">
	import X from 'lucide-svelte/icons/x'
	import { fuzzyFilter } from '$lib/utils/fuzzy'
	import { ws } from '$lib/model/workspace.svelte'

	let {
		targetKind = 'any',
		selectedId = null,
		unresolvedPointer = null,
		documentId,
		onSelect,
		onClear,
	}: {
		targetKind?: 'component' | 'parameter' | 'any'
		selectedId?: string | null
		unresolvedPointer?: string | null
		documentId: string
		onSelect: (targetId: string) => void
		onClear?: () => void
	} = $props()

	let open = $state(false)
	let query = $state('')
	let cursor = $state(0)
	let creating = $state(false)
	let createName = $state('')
	let openUpward = $state(false)
	let buttonElement: HTMLButtonElement
	let panelElement: HTMLDivElement | undefined = $state()
	let inputElement: HTMLInputElement | undefined = $state()

	interface Candidate {
		id: string
		name: string
		kind: 'component' | 'parameter'
		documentName: string
	}

	const allCandidates = $derived.by<Candidate[]>(() => {
		const candidates: Candidate[] = []
		for (const component of Object.values(ws.components)) {
			candidates.push({
				id: component.id,
				name: component.name,
				kind: 'component',
				documentName: ws.documents[component.documentId]?.name ?? '?',
			})
		}
		for (const parameter of Object.values(ws.parameters)) {
			candidates.push({
				id: parameter.id,
				name: `${parameter.name} (${parameter.in})`,
				kind: 'parameter',
				documentName: ws.documents[parameter.documentId]?.name ?? '?',
			})
		}
		return candidates
	})

	const filtered = $derived.by<Candidate[]>(() => {
		const pool = allCandidates.filter((candidate) => (targetKind === 'any' ? true : candidate.kind === targetKind))
		return fuzzyFilter(pool, query, (candidate) => `${candidate.name} ${candidate.documentName}`).slice(0, 60)
	})

	const selectedName = $derived.by<string | null>(() => {
		if (selectedId) {
			const component = ws.components[selectedId]
			if (component) return component.name
			const parameter = ws.parameters[selectedId]
			if (parameter) return `${parameter.name} (${parameter.in})`
		}
		if (unresolvedPointer) return unresolvedPointer
		return null
	})

	function toggle() {
		if (open) {
			open = false
			return
		}
		query = ''
		cursor = 0
		const rect = buttonElement.getBoundingClientRect()
		openUpward = rect.bottom + 340 > window.innerHeight && rect.top > 360
		open = true
		setTimeout(() => inputElement?.focus(), 0)
	}

	function handleWindowClick(event: MouseEvent) {
		if (!open) return
		if (buttonElement.contains(event.target as Node) || panelElement?.contains(event.target as Node)) return
		open = false
	}

	function select(candidate: Candidate) {
		onSelect(candidate.id)
		open = false
	}

	function commitCreate() {
		const name = createName.trim()
		if (!name) return
		const id = ws.addComponent(documentId, name, { kind: 'object', properties: [] })
		ws.flush()
		onSelect(id)
		creating = false
		createName = ''
		open = false
	}

	function handleKeydown(event: KeyboardEvent) {
		switch (event.key) {
			case 'Escape':
				open = false
				break
			case 'ArrowDown':
				event.preventDefault()
				cursor = Math.min(cursor + 1, Math.max(filtered.length - 1, 0))
				break
			case 'ArrowUp':
				event.preventDefault()
				cursor = Math.max(cursor - 1, 0)
				break
			case 'Home':
				if (filtered.length > 0) {
					event.preventDefault()
					cursor = 0
				}
				break
			case 'End':
				if (filtered.length > 0) {
					event.preventDefault()
					cursor = filtered.length - 1
				}
				break
			case 'Enter':
				event.preventDefault()
				if (creating) {
					commitCreate()
				} else if (filtered[cursor]) {
					select(filtered[cursor])
				} else if (query.trim()) {
					creating = true
					createName = query.trim()
				}
				break
		}
	}
</script>

<svelte:window onclick={handleWindowClick} />

<div class="relative flex-1 min-w-0">
	<button
		bind:this={buttonElement}
		type="button"
		class="flex w-full items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1 text-left font-mono text-xs hover:border-ring"
		aria-expanded={open}
		aria-haspopup="listbox"
		onclick={toggle}
	>
		{#if selectedName}
			<span class="truncate text-primary">{selectedName}</span>
		{:else}
			<span class="text-muted-foreground">Link a schema…</span>
		{/if}
	</button>

	{#if open}
		<div
			bind:this={panelElement}
			class="absolute z-50 w-72 max-w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-lg {openUpward ? 'bottom-full mb-1' : 'mt-1'}"
			role="dialog"
			aria-label="Choose a reference target"
		>
			<div class="border-b border-border p-2">
				<input
					bind:this={inputElement}
					bind:value={query}
					onkeydown={handleKeydown}
					class="w-full rounded bg-background px-2 py-1 text-sm outline-none placeholder:text-muted-foreground"
					placeholder="Filter schemas…"
					role="combobox"
					aria-expanded="true"
					aria-controls="toasty-ref-options"
				/>
			</div>
			<div id="toasty-ref-options" class="max-h-64 overflow-y-auto py-1" role="listbox">
				{#each filtered as candidate, index (candidate.id)}
					<button
						type="button"
						role="option"
						aria-selected={cursor === index}
						id={`toasty-ref-option-${index}`}
						class="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm {cursor === index ? 'bg-accent text-accent-foreground' : ''}"
						onmouseenter={() => (cursor = index)}
						onclick={() => select(candidate)}
					>
						<span class="truncate font-mono text-xs">{candidate.name}</span>
						<span class="shrink-0 text-[10px] uppercase text-muted-foreground">
							{candidate.kind === 'parameter' ? 'param' : candidate.documentName}
						</span>
					</button>
				{:else}
					<p class="px-3 py-2 text-xs text-muted-foreground">No matches — press Enter to create “{query.trim()}”</p>
				{/each}
			</div>
			{#if creating}
				<div class="flex items-center gap-2 border-t border-border p-2">
					<input
						bind:value={createName}
						class="w-full rounded bg-background px-2 py-1 text-sm outline-none"
						placeholder="New schema name"
						onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), commitCreate())}
					/>
					<button class="rounded bg-primary px-2 py-1 text-xs font-medium text-primary-foreground" onclick={commitCreate}>Create</button>
				</div>
			{:else}
				<button
					type="button"
					class="w-full border-t border-border px-3 py-2 text-left text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground"
					onclick={() => {
						creating = true
						createName = query.trim()
					}}
				>
					+ New schema{query.trim() ? `: ${query.trim()}` : ''}
				</button>
			{/if}
			<div class="flex gap-3 border-t border-border px-3 py-1.5 text-[10px] text-muted-foreground">
				<span>↑↓ choose</span><span>⏎ link</span><span>esc close</span>
			</div>
		</div>
	{/if}
</div>

{#if selectedId && onClear}
	<button
		type="button"
		class="shrink-0 rounded p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
		title="Unlink reference"
		aria-label="Unlink reference"
		onclick={onClear}
	>
		<X class="h-3 w-3" aria-hidden="true" />
	</button>
{/if}
