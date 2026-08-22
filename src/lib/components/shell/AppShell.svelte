<script lang="ts">
	import { ws } from '$lib/model/workspace.svelte'
	import Sidebar from './Sidebar.svelte'
	import TabBar from './TabBar.svelte'
	import StatusBar from './StatusBar.svelte'
	import PreviewPane from './PreviewPane.svelte'
	import CommandPalette from './CommandPalette.svelte'
	import ThemeToggle from './ThemeToggle.svelte'
	import RelationshipMap from '$lib/components/map/RelationshipMap.svelte'
	import DocumentEditor from '$lib/components/editors/DocumentEditor.svelte'
	import ComponentEditor from '$lib/components/editors/ComponentEditor.svelte'
	import ParameterEditor from '$lib/components/editors/ParameterEditor.svelte'
	import OperationEditor from '$lib/components/editors/OperationEditor.svelte'
	import PathEditor from '$lib/components/editors/PathEditor.svelte'
	import { parseSpecText } from '$lib/openapi/parse'
	import { importSpecDocument } from '$lib/openapi/import'
	import { generateSpec, serializeSpec } from '$lib/openapi/generate'
	import { desktop, isDesktop } from '$lib/desktop/tauri'
	import { onMount } from 'svelte'
	import Search from 'lucide-svelte/icons/search'
import FolderOpen from 'lucide-svelte/icons/folder-open'
import Save from 'lucide-svelte/icons/save'
import Upload from 'lucide-svelte/icons/upload'
import Undo2 from 'lucide-svelte/icons/undo-2'
import Redo2 from 'lucide-svelte/icons/redo-2'
import PanelLeft from 'lucide-svelte/icons/panel-left'
import PanelRight from 'lucide-svelte/icons/panel-right'
import LoaderCircle from 'lucide-svelte/icons/loader-circle'
import Flame from 'lucide-svelte/icons/flame'
import Plus from 'lucide-svelte/icons/plus'
import ChefHat from 'lucide-svelte/icons/chef-hat'

	let paletteOpen = $state(false)
	let viewMode = $state<'edit' | 'map'>('edit')
	let previewOpen = $state(true)
	let sidebarOpen = $state(true)
	let previewUserToggled = $state(false)
	let fileInput: HTMLInputElement

	let desktopMode = $state(false)
	let workspaceRoot = $state('')
	let changedFiles = $state<string[]>([])
	let busyLabel = $state('')

	const ROOT_KEY = 'toasty.root'

	onMount(() => {
		desktopMode = isDesktop()
		if (!desktopMode) return
		const saved = localStorage.getItem(ROOT_KEY)
		if (saved) void openRoot(saved)
	})

	// Below 1180px the fixed 420px preview starves the editor; auto-tuck it
	// unless the user explicitly asked for it in this session.
	const narrowQuery = '(max-width: 1180px)'
	function applyNarrow(matches: boolean) {
		if (matches && !previewUserToggled) previewOpen = false
	}
	$effect(() => {
		const media = window.matchMedia(narrowQuery)
		applyNarrow(media.matches)
		const listener = (event: MediaQueryListEvent) => applyNarrow(event.matches)
		media.addEventListener('change', listener)
		return () => media.removeEventListener('change', listener)
	})

	const selected = $derived.by(() => {
		const id = ws.selectedId
		if (!id) return null
		if (ws.documents[id]) return { kind: 'document' as const, entity: ws.documents[id] }
		if (ws.components[id]) return { kind: 'component' as const, entity: ws.components[id] }
		if (ws.parameters[id]) return { kind: 'parameter' as const, entity: ws.parameters[id] }
		if (ws.paths[id]) return { kind: 'path' as const, entity: ws.paths[id] }
		if (ws.operations[id]) return { kind: 'operation' as const, entity: ws.operations[id] }
		return null
	})

	function relativeOf(absolutePath: string, root: string): string {
		return absolutePath.startsWith(`${root}/`) ? absolutePath.slice(root.length + 1) : absolutePath
	}

	async function importAbsolutePath(absolutePath: string, root: string): Promise<void> {
		const relative = relativeOf(absolutePath, root)
		try {
			const text = await desktop.readFile(absolutePath)
			const { data } = parseSpecText(text, relative)
			ws.txn(`Load ${relative}`, () => {
				const existing = Object.values(ws.documents).find((document) => document.name === relative)
				if (existing) ws.deleteDocument(existing.id)
				const result = importSpecDocument(ws.exportForStorage().content, relative, data)
				ws.applyImport(result.content)
			})
		} catch (error) {
			console.error(`Failed to import ${relative}:`, error)
		}
	}

	async function openRoot(root: string) {
		busyLabel = 'Opening workspace…'
		try {
			const nodes = await desktop.scanWorkspace(root)
			const specPaths = nodes
				.filter((node) => !node.isDir && /\.(yaml|yml|json)$/i.test(node.name))
				.map((node) => node.path)
			const summaries = specPaths.length > 0 ? await desktop.indexSpecs(specPaths) : []
			for (const summary of summaries.filter((entry) => !entry.error)) {
				await importAbsolutePath(summary.path, root)
			}
			ws.flush()
			workspaceRoot = root
			localStorage.setItem(ROOT_KEY, root)
			await desktop.watchWorkspace(root)
			await desktop.onWorkspaceChanged((paths) => {
				changedFiles = [...new Set([...changedFiles.filter((file) => !paths.includes(file)), ...paths])]
			})
		} catch (error) {
			alert(`Workspace open failed: ${(error as Error).message}`)
		} finally {
			busyLabel = ''
		}
	}

	async function reloadChanged() {
		const root = workspaceRoot
		const files = changedFiles
		changedFiles = []
		for (const absolutePath of files) {
			await importAbsolutePath(absolutePath, root)
		}
	}

	async function saveActiveToDisk() {
		const docId = ws.activeDocId || Object.keys(ws.documents)[0]
		if (!docId || !workspaceRoot) return
		const document = ws.documents[docId]
		const spec = generateSpec(ws.exportForStorage().content, docId)
		const format = /\.json$/i.test(document.name) ? 'json' : 'yaml'
		await desktop.writeFile(`${workspaceRoot}/${document.name}`, serializeSpec(spec, format))
		ws.markClean()
	}

	function handleKeydown(event: KeyboardEvent) {
		const mod = event.metaKey || event.ctrlKey
		if (mod && event.key.toLowerCase() === 'k') {
			event.preventDefault()
			paletteOpen = !paletteOpen
			return
		}
		if (mod && event.key.toLowerCase() === 'z') {
			event.preventDefault()
			if (event.shiftKey) ws.redo()
			else ws.undo()
			return
		}
		if (mod && event.key.toLowerCase() === 'y') {
			event.preventDefault()
			ws.redo()
			return
		}
		if (mod && event.key.toLowerCase() === 's') {
			event.preventDefault()
			ws.flush()
			ws.persistLocal()
			if (desktopMode && workspaceRoot) {
				void saveActiveToDisk()
			} else {
				ws.markClean()
			}
		}
		if (mod && event.key.toLowerCase() === 'b') {
			event.preventDefault()
			sidebarOpen = !sidebarOpen
		}
	}

	async function handleImportChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement
		const file = input.files?.[0]
		input.value = ''
		if (!file) return
		try {
			const text = await file.text()
			const { data } = parseSpecText(text, file.name)
			const result = ws.txn(`Import ${file.name}`, () => importSpecDocument(ws.exportForStorage().content, file.name, data))
			ws.applyImport(result.content)
			ws.flush()
			ws.openEntity(result.documentId)
		} catch (error) {
			alert(`Import failed: ${(error as Error).message}`)
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />
<input bind:this={fileInput} type="file" accept=".yaml,.yml,.json,application/json,text/yaml" class="hidden" onchange={handleImportChange} />

<div class="flex h-screen flex-col bg-background text-foreground">
	<header class="flex h-11 shrink-0 items-center gap-2 border-b border-border bg-card px-3">
		<button
			type="button"
			class="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
			onclick={() => (sidebarOpen = !sidebarOpen)}
			aria-pressed={sidebarOpen}
			title="Toggle sidebar (⌘B)"
		>
			<PanelLeft class="h-4 w-4" aria-hidden="true" />
		</button>

		<span class="flex select-none items-center gap-1.5 font-semibold tracking-tight">
			<span class="steam relative inline-flex text-primary" aria-hidden="true">
				<span class="absolute -top-2.5 left-1 text-[8px]">ˎ</span>
				<span class="absolute -top-3 left-2 text-[9px]">ˊ</span>
				<span class="absolute -top-2 left-3 text-[8px]">ˎ</span>
				<Flame class="h-4 w-4" />
			</span>
			<span>Toasty</span>
			<span class="hidden text-xs font-normal italic text-muted-foreground md:inline">crisp specs only 🍞</span>
		</span>

		<button
			type="button"
			class="ml-1 flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:border-ring hover:text-foreground"
			onclick={() => (paletteOpen = true)}
		>
			<Search class="h-3.5 w-3.5" aria-hidden="true" />
			Search & commands
			<kbd class="ml-1 rounded border border-border px-1 font-mono text-[10px]">⌘K</kbd>
		</button>

		{#if busyLabel}
			<span class="flex items-center gap-1.5 text-xs text-muted-foreground">
				<LoaderCircle class="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
				{busyLabel}
			</span>
		{/if}
		{#if changedFiles.length > 0}
			<button
				type="button"
				class="rounded-md border border-amber-500/50 px-2 py-1 text-xs text-amber-600 hover:bg-amber-500/10 dark:text-amber-400"
				onclick={() => void reloadChanged()}
				title={changedFiles.join('\n')}
			>
				↻ {changedFiles.length} file{changedFiles.length === 1 ? '' : 's'} changed on disk
			</button>
		{/if}

		<div class="ml-auto flex items-center gap-1">
			{#if desktopMode}
				<button
					type="button"
					class="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground"
					onclick={() => {
						void desktop.pickFolder().then((root) => {
							if (root) void openRoot(root)
						})
					}}
				>
					<FolderOpen class="h-3.5 w-3.5" aria-hidden="true" />
					{workspaceRoot ? workspaceRoot.split('/').pop() : 'Open Folder…'}
				</button>
				{#if workspaceRoot}
					<button type="button" class="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground" onclick={() => void saveActiveToDisk()}>
						<Save class="h-3.5 w-3.5" aria-hidden="true" />
						Save
					</button>
				{/if}
			{/if}
			<button type="button" class="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground" onclick={() => fileInput.click()}>
				<Upload class="h-3.5 w-3.5" aria-hidden="true" />
				Import
			</button>
			<button type="button" class="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground disabled:opacity-40" onclick={() => ws.undo()} disabled={!ws.canUndo} title="Undo (⌘Z)" aria-label="Undo">
				<Undo2 class="h-3.5 w-3.5" aria-hidden="true" />
			</button>
			<button type="button" class="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground disabled:opacity-40" onclick={() => ws.redo()} disabled={!ws.canRedo} title="Redo (⇧⌘Z)" aria-label="Redo">
				<Redo2 class="h-3.5 w-3.5" aria-hidden="true" />
			</button>
			<button
				type="button"
				class="rounded-md p-1.5 {previewOpen ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-accent'}"
				onclick={() => {
					previewUserToggled = true
					previewOpen = !previewOpen
				}}
				aria-pressed={previewOpen}
				title="Toggle live preview"
			>
				<PanelRight class="h-4 w-4" aria-hidden="true" />
			</button>
			<ThemeToggle />
		</div>
	</header>
		<div class="flex h-9 shrink-0 items-center gap-2 border-b border-border bg-card px-3">
			<div class="flex overflow-hidden rounded-md border border-border" role="tablist" aria-label="Workspace view">
				<button type="button" role="tab" aria-selected={viewMode === 'edit'} class="px-3 py-1 text-xs {viewMode === 'edit' ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-accent'}" onclick={() => (viewMode = 'edit')}>
					Editor
				</button>
				<button type="button" role="tab" aria-selected={viewMode === 'map'} class="px-3 py-1 text-xs {viewMode === 'map' ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-accent'}" onclick={() => (viewMode = 'map')}>
					Map
				</button>
			</div>
			{#if viewMode === 'map'}
				<span class="text-[10px] text-muted-foreground">every arrow is a $ref — click a node to open it</span>
			{/if}
		</div>
		{#if viewMode === 'map'}
			<div class="min-h-0 flex-1">
				<RelationshipMap />
			</div>
		{:else}
		<TabBar />

		<div class="flex min-h-0 flex-1">
		{#if sidebarOpen}
			<Sidebar />
		{/if}

		<main class="min-w-[320px] flex-1 overflow-y-auto p-5">
			{#if selected}
				{#if selected.kind === 'document'}
					<DocumentEditor document={selected.entity} />
				{:else if selected.kind === 'component'}
					<ComponentEditor component={selected.entity} />
				{:else if selected.kind === 'parameter'}
					<ParameterEditor parameter={selected.entity} />
				{:else if selected.kind === 'path'}
					<PathEditor path={selected.entity} />
				{:else}
					<OperationEditor operation={selected.entity} />
				{/if}
			{:else}
				<div class="mx-auto mt-20 max-w-md text-center">
					<ChefHat class="mx-auto mb-4 h-10 w-10 text-primary" aria-hidden="true" />
					<h1 class="mb-1 text-lg font-semibold">Fresh bread, meet your API.</h1>
					<p class="mb-6 text-sm leading-relaxed text-muted-foreground">
						Everything is a schema, everything is a reference. Pick something from the sidebar or
						drag it straight into an operation.
					</p>
					<div class="flex flex-wrap items-center justify-center gap-2">
						<button
							type="button"
							class="flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:brightness-105"
							onclick={() => {
								const docId = ws.activeDocId || Object.keys(ws.documents)[0]
								if (!docId) return
								const id = ws.addPath(docId, '/new-resource')
								ws.flush()
								ws.openEntity(id)
							}}
						>
							<Plus class="h-4 w-4" aria-hidden="true" />
							Add a path
						</button>
						<button
							type="button"
							class="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm hover:border-ring"
							onclick={() => fileInput.click()}
						>
							<Upload class="h-4 w-4" aria-hidden="true" />
							Import a spec
						</button>
						<button
							type="button"
							class="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm hover:border-ring"
							onclick={() => (paletteOpen = true)}
						>
							<Search class="h-4 w-4" aria-hidden="true" />
							⌘K for everything else
						</button>
					</div>
				</div>
			{/if}
		</main>

		{#if previewOpen}
			<PreviewPane />
		{/if}
	</div>
	{/if}

	<StatusBar />
</div>

<CommandPalette open={paletteOpen} onClose={() => (paletteOpen = false)} onImportFile={() => fileInput.click()} />
