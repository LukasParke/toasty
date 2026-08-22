<script lang="ts">
	import { ws } from '$lib/model/workspace.svelte'
	import { generateSpec, generateEntityFragment, serializeSpec } from '$lib/openapi/generate'
	import { highlightSpec } from '$lib/utils/highlight'
	import type { ContentState } from '$lib/model/types'
	import Copy from 'lucide-svelte/icons/copy'
import Check from 'lucide-svelte/icons/check'
import Download from 'lucide-svelte/icons/download'

	let format = $state<'yaml' | 'json'>('yaml')
	let scope = $state<'selection' | 'document'>('document')
	let copied = $state(false)

	const content = $derived(
		$state.snapshot({
			documents: ws.documents,
			components: ws.components,
			paths: ws.paths,
			operations: ws.operations,
			parameters: ws.parameters,
		}) as ContentState,
	)
	const activeDocId = $derived(ws.activeDocId || Object.keys(content.documents)[0] || '')

	function computeText(): string {
		try {
			if (scope === 'selection' && ws.selectedId && ws.selectedId !== activeDocId) {
				const fragment = generateEntityFragment(content, ws.selectedId)
				if (fragment) return serializeSpec(fragment, format)
			}
			if (!activeDocId) return '# empty workspace'
			return serializeSpec(generateSpec(content, activeDocId), format)
		} catch (error) {
			return `# generation failed: ${(error as Error).message}`
		}
	}

	let plainText = $state('# …')

	// Debounced: serializing multi-thousand-line specs on every keystroke would stall typing.
	$effect(() => {
		void content
		void activeDocId
		void ws.selectedId
		void format
		void scope
		const timer = setTimeout(() => {
			plainText = computeText()
		}, 250)
		return () => clearTimeout(timer)
	})

	const highlighted = $derived(highlightSpec(plainText, format))

	async function copyToClipboard() {
		try {
			await navigator.clipboard.writeText(plainText)
			copied = true
			setTimeout(() => (copied = false), 1500)
		} catch {
			/* clipboard unavailable */
		}
	}

	function download() {
		if (!activeDocId) return
		const spec = generateSpec(content, activeDocId)
		const name = (content.documents[activeDocId]?.name ?? 'openapi').replace(
			/\.(yaml|yml|json)$/i,
			format === 'json' ? '.json' : '.yaml',
		)
		const blob = new Blob([serializeSpec(spec, format)], {
			type: format === 'json' ? 'application/json' : 'text/yaml',
		})
		const url = URL.createObjectURL(blob)
		const anchor = document.createElement('a')
		anchor.href = url
		anchor.download = name
		anchor.click()
		URL.revokeObjectURL(url)
	}
</script>

<div class="flex h-full w-[420px] shrink-0 flex-col border-l border-border bg-sidebar">
	<div class="flex h-9 items-center gap-1 border-b border-border px-2">
		<span class="mr-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Preview</span>
		<button type="button" class="rounded px-1.5 py-0.5 text-xs {scope === 'selection' ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-accent'}" onclick={() => (scope = 'selection')}>selection</button>
		<button type="button" class="rounded px-1.5 py-0.5 text-xs {scope === 'document' ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-accent'}" onclick={() => (scope = 'document')}>document</button>
		<span class="mx-1 h-4 w-px bg-border"></span>
		<button type="button" class="rounded px-1.5 py-0.5 font-mono text-xs {format === 'yaml' ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-accent'}" onclick={() => (format = 'yaml')}>yaml</button>
		<button type="button" class="rounded px-1.5 py-0.5 font-mono text-xs {format === 'json' ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-accent'}" onclick={() => (format = 'json')}>json</button>
		<div class="ml-auto flex items-center gap-0.5">
			<button
				type="button"
				class="rounded p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
				onclick={() => void copyToClipboard()}
				title="Copy to clipboard"
				aria-label="Copy spec to clipboard"
			>
				{#if copied}
					<Check class="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
				{:else}
					<Copy class="h-3.5 w-3.5" aria-hidden="true" />
				{/if}
			</button>
			<button type="button" class="rounded p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground" onclick={download} title="Download file" aria-label="Download spec file">
				<Download class="h-3.5 w-3.5" aria-hidden="true" />
			</button>
		</div>
	</div>
	<pre class="flex-1 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-foreground/90">{@html highlighted}</pre>
</div>
