<script lang="ts">
	import { ws } from '$lib/model/workspace.svelte'
	import { fuzzyFilter, fuzzyScore } from '$lib/utils/fuzzy'
	import Plus from 'lucide-svelte/icons/plus'
import FilePlus2 from 'lucide-svelte/icons/file-plus'
import Upload from 'lucide-svelte/icons/upload'
import Undo2 from 'lucide-svelte/icons/undo-2'
import Redo2 from 'lucide-svelte/icons/redo-2'
import ArrowRight from 'lucide-svelte/icons/arrow-right'
import Search from 'lucide-svelte/icons/search'
import AlertTriangle from 'lucide-svelte/icons/triangle-alert'
import CheckCircle2 from 'lucide-svelte/icons/circle-check'
import XCircle from 'lucide-svelte/icons/circle-x'
import Braces from 'lucide-svelte/icons/braces'
	import type { ComponentType, SvelteComponentTyped } from 'svelte'
	import type { IconProps } from "lucide-svelte";

	let {
		open,
		onClose,
		onImportFile,
	}: {
		open: boolean
		onClose: () => void
		onImportFile: () => void
	} = $props()

	const inputCls = 'h-7 w-full rounded border border-input bg-background px-2 text-xs outline-none'

	let query = $state('')
	let cursor = $state(0)

	interface Action {
		id: string
		label: string
		hint: string
		kbd?: string
		icon: ComponentType<SvelteComponentTyped<IconProps>>
		run: () => void
	}

	const activeDocId = $derived(ws.activeDocId || Object.keys(ws.documents)[0] || '')

	const actions = $derived.by<Action[]>(() => {
		const list: Action[] = [
			{
				id: 'add-path',
				label: 'Add path',
				hint: 'path',
				icon: Plus,
				run: () => {
					if (!activeDocId) return
					const id = ws.addPath(activeDocId, '/new-resource')
					ws.flush()
					ws.openEntity(id)
				},
			},
			{
				id: 'add-schema',
				label: 'Add schema',
				hint: 'component',
				icon: Braces,
				run: () => {
					if (!activeDocId) return
					let index = Object.values(ws.components).filter((component) => component.documentId === activeDocId).length + 1
					while (Object.values(ws.components).some((component) => component.name === `Schema${index}`)) index += 1
					const id = ws.addComponent(activeDocId, `Schema${index}`, { kind: 'object', properties: [] })
					ws.flush()
					ws.openEntity(id)
				},
			},
			{
				id: 'add-document',
				label: 'New document',
				hint: 'workspace',
				icon: FilePlus2,
				run: () => {
					let index = Object.keys(ws.documents).length + 1
					while (Object.values(ws.documents).some((document) => document.name === `api-${index}.yaml`)) index += 1
					const id = ws.createDocument(`api-${index}.yaml`)
					ws.flush()
					ws.openEntity(id)
				},
			},
			{ id: 'import', label: 'Import spec file…', hint: 'yaml / json', icon: Upload, run: onImportFile },
			{ id: 'undo', label: 'Undo', hint: ws.undoLabel ?? '', kbd: '⌘Z', icon: Undo2, run: () => ws.undo() },
			{ id: 'redo', label: 'Redo', hint: ws.redoLabel ?? '', kbd: '⇧⌘Z', icon: Redo2, run: () => ws.redo() },
		]
		return list
	})

	interface Entry {
		id: string
		label: string
		hint: string
		kbd?: string
		group: string
		icon: ComponentType<SvelteComponentTyped<IconProps>>
		run: () => void
	}

	const entries = $derived.by<Entry[]>(() => {
		const list: Entry[] = actions.map((action) => ({
			id: action.id,
			label: action.label,
			hint: action.hint,
			kbd: action.kbd,
			group: 'Actions',
			icon: action.icon,
			run: action.run,
		}))
		for (const path of Object.values(ws.paths)) {
			list.push({ id: path.id, label: path.path, hint: 'path', group: 'Go to', icon: ArrowRight, run: () => ws.openEntity(path.id) })
		}
		for (const component of Object.values(ws.components)) {
			list.push({ id: component.id, label: component.name, hint: 'schema', group: 'Go to', icon: Braces, run: () => ws.openEntity(component.id) })
		}
		for (const parameter of Object.values(ws.parameters)) {
			list.push({ id: parameter.id, label: parameter.name, hint: parameter.in, group: 'Go to', icon: ArrowRight, run: () => ws.openEntity(parameter.id) })
		}
		for (const operation of Object.values(ws.operations)) {
			const path = ws.paths[operation.pathId]
			list.push({
				id: operation.id,
				label: `${operation.method.toUpperCase()} ${path?.path ?? ''}`,
				hint: 'operation',
				group: 'Go to',
				icon: ArrowRight,
				run: () => ws.openEntity(operation.id),
			})
		}
		return list
	})

	const results = $derived.by<Entry[]>(() => {
		if (query.trim() === '') {
			return [...entries]
				.sort((a, b) => (a.group === b.group ? 0 : a.group === 'Actions' ? -1 : 1))
				.slice(0, 12)
		}
		return fuzzyFilter(entries, query, (entry) => `${entry.label} ${entry.group}`)
			.filter((entry) => fuzzyScore(query.trim(), entry.label) >= 0)
			.slice(0, 12)
	})

	const grouped = $derived.by<{ group: string; items: Entry[] }[]>(() => {
		const groups = new Map<string, Entry[]>()
		for (const entry of results) {
			const existing = groups.get(entry.group) ?? []
			existing.push(entry)
			groups.set(entry.group, existing)
		}
		return [...groups.entries()].map(([group, items]) => ({ group, items }))
	})

	function reset() {
		query = ''
		cursor = 0
	}

	function close() {
		reset()
		onClose()
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			close()
			return
		}
		if (event.key === 'ArrowDown') {
			event.preventDefault()
			cursor = Math.min(cursor + 1, Math.max(results.length - 1, 0))
		}
		if (event.key === 'ArrowUp') {
			event.preventDefault()
			cursor = Math.max(cursor - 1, 0)
		}
		if (event.key === 'Enter') {
			event.preventDefault()
			const entry = results[cursor]
			if (entry) {
				entry.run()
				close()
			}
		}
	}

	function flatIndex(groupIndex: number, itemIndex: number): number {
		let count = 0
		for (let i = 0; i < groupIndex; i += 1) count += grouped[i].items.length
		return count + itemIndex
	}
</script>

<svelte:window onkeydown={(event) => open && handleKeydown(event)} />

{#if open}
	<div
		class="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-24"
		role="presentation"
		onclick={(event) => event.target === event.currentTarget && close()}
	>
		<div
			class="w-[520px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-2xl"
			role="dialog"
			aria-modal="true"
			aria-label="Command palette"
		>
			<div class="flex items-center gap-2 border-b border-border px-3">
				<Search class="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
				<input
					class="h-11 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
					placeholder="Type a command or search…"
					bind:value={query}
					oninput={() => (cursor = 0)}
					role="combobox"
					aria-expanded="true"
					aria-controls="toasty-palette-results"
				/>
			</div>
			<div id="toasty-palette-results" class="max-h-80 overflow-y-auto py-1" role="listbox">
				{#each grouped as group, groupIndex (group.group)}
					<p class="px-4 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{group.group}</p>
					{#each group.items as entry, itemIndex (entry.id)}
						{@const index = flatIndex(groupIndex, itemIndex)}
						{@const Icon = entry.icon}
						<button
							type="button"
							role="option"
							aria-selected={index === cursor}
							class="flex w-full items-center gap-2.5 px-4 py-1.5 text-left text-sm {index === cursor ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/60'}"
							onmouseenter={() => (cursor = index)}
							onclick={() => {
								entry.run()
								close()
							}}
						>
							<Icon class="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
							<span class="truncate">{entry.label}</span>
							{#if entry.kbd}
								<kbd class="ml-auto shrink-0 rounded border border-border px-1 font-mono text-[10px] text-muted-foreground">{entry.kbd}</kbd>
							{/if}
							<span class="ml-auto shrink-0 text-[10px] uppercase text-muted-foreground {entry.kbd ? 'hidden' : ''}">{entry.hint}</span>
						</button>
					{/each}
				{:else}
					<p class="px-4 py-6 text-center text-sm text-muted-foreground">Nothing on the menu. Try another crumb.</p>
				{/each}
			</div>
			<div class="flex items-center gap-3 border-t border-border px-4 py-1.5 text-[10px] text-muted-foreground">
				<span>↑↓ navigate</span>
				<span>⏎ run</span>
				<span>esc close</span>
			</div>
		</div>
	</div>
{/if}
