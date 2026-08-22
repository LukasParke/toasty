<script lang="ts">
	import X from 'lucide-svelte/icons/x'
import Trash2 from 'lucide-svelte/icons/trash-2'
	import { ws } from "$lib/model/workspace.svelte"
	import { HTTP_METHODS, type PathEntity } from "$lib/model/types"

	let { path }: { path: PathEntity } = $props()

	const inputCls = "h-8 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring"

	const methodColor: Record<string, string> = {
		get: "text-emerald-500 border-emerald-500/40 hover:bg-emerald-500/10",
		post: "text-sky-500 border-sky-500/40 hover:bg-sky-500/10",
		put: "text-amber-500 border-amber-500/40 hover:bg-amber-500/10",
		patch: "text-violet-500 border-violet-500/40 hover:bg-violet-500/10",
		delete: "text-red-500 border-red-500/40 hover:bg-red-500/10",
		head: "text-teal-500 border-teal-500/40 hover:bg-teal-500/10",
		options: "text-cyan-500 border-cyan-500/40 hover:bg-cyan-500/10",
		trace: "text-fuchsia-500 border-fuchsia-500/40 hover:bg-fuchsia-500/10",
	}
</script>

<div class="space-y-4">
	<div class="grid grid-cols-[1fr_220px] gap-2">
		<label class="block">
			<span class="mb-1 block text-xs font-medium text-muted-foreground">Path</span>
			<input
				class={`${inputCls} font-mono`}
				value={path.path}
				onchange={(event) => {
					const next = (event.currentTarget as HTMLInputElement).value.trim()
					if (next && next !== path.path) ws.updatePath(path.id, { path: next })
				}}
			/>
		</label>
		<label class="block">
			<span class="mb-1 block text-xs font-medium text-muted-foreground">Summary</span>
			<input class={inputCls} value={path.summary ?? ""} onchange={(event) => ws.updatePath(path.id, { summary: (event.currentTarget as HTMLInputElement).value.trim() || undefined })} />
		</label>
	</div>

	<textarea
		class="h-14 w-full resize-y rounded-md border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus-visible:border-ring"
		placeholder="Description…"
		value={path.description ?? ""}
		onchange={(event) => ws.updatePath(path.id, { description: (event.currentTarget as HTMLTextAreaElement).value.trim() || undefined })}
	/>

	<section class="rounded-lg border border-border/60 p-3">
		<h3 class="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Operations</h3>
		<div class="flex flex-wrap gap-1.5">
			{#each HTTP_METHODS as method (method)}
				{@const operationId = path.operationIds[method]}
				{#if operationId}
					<button
						type="button"
						class="rounded border px-2 py-1 font-mono text-xs uppercase {methodColor[method]}"
						onclick={() => ws.openEntity(operationId!)}
					>
						{method}
					</button>
				{:else}
					<button
						type="button"
						class="rounded border border-dashed border-border/60 px-2 py-1 font-mono text-xs uppercase text-muted-foreground hover:border-ring hover:text-foreground"
						onclick={() => ws.addOperation(path.id, method)}
					>
						+{method}
					</button>
				{/if}
			{/each}
		</div>
	</section>

	<button
		type="button"
		class="flex items-center gap-1.5 rounded-md border border-destructive/40 px-2 py-1 text-xs text-destructive hover:bg-destructive/10"
		onclick={() => confirm(`Delete ${path.path} and its operations?`) && ws.deletePath(path.id)}
	>
		<Trash2 class="h-3.5 w-3.5" aria-hidden="true" /> Delete path
	</button>
</div>
