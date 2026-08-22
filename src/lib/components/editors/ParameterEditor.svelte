<script lang="ts">
	import X from 'lucide-svelte/icons/x'
import Trash2 from 'lucide-svelte/icons/trash-2'
	import { ws } from "$lib/model/workspace.svelte"
	import type { ParameterEntity } from "$lib/model/types"
	import SchemaValueEditor from "./SchemaValueEditor.svelte"

	let { parameter }: { parameter: ParameterEntity } = $props()

	const inputCls = "h-8 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring"

	function update(patch: Partial<ParameterEntity>, label: string) {
		ws.updateParameter(parameter.id, patch, label)
	}
</script>

<div class="space-y-4">
	<div class="grid grid-cols-[1fr_120px_auto] items-end gap-2">
		<label class="block">
			<span class="mb-1 block text-xs font-medium text-muted-foreground">Name</span>
			<input
				class={`${inputCls} font-mono`}
				value={parameter.name}
				onchange={(event) => update({ name: (event.currentTarget as HTMLInputElement).value.trim() || parameter.name }, "Rename parameter")}
			/>
		</label>
		<label class="block">
			<span class="mb-1 block text-xs font-medium text-muted-foreground">In</span>
			<select
				class="h-8 w-full rounded-md border border-input bg-background px-1.5 text-sm"
				value={parameter.in}
				onchange={(event) => update({ in: (event.currentTarget as HTMLSelectElement).value as ParameterEntity["in"], required: (event.currentTarget as HTMLSelectElement).value === "path" ? true : parameter.required }, "Move parameter location")}
			>
				<option value="query">query</option>
				<option value="header">header</option>
				<option value="path">path</option>
				<option value="cookie">cookie</option>
			</select>
		</label>
		<label class="flex h-8 items-center gap-1.5 pb-0.5 text-sm" title="Required">
			<input
				type="checkbox"
				checked={parameter.required}
				disabled={parameter.in === "path"}
				onchange={() => update({ required: !parameter.required }, "Toggle required")}
			/>
			required
		</label>
	</div>

	<label class="block">
		<span class="mb-1 block text-xs font-medium text-muted-foreground">Description</span>
		<textarea
			class="h-14 w-full resize-y rounded-md border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus-visible:border-ring"
			value={parameter.description ?? ""}
			onchange={(event) => update({ description: (event.currentTarget as HTMLTextAreaElement).value.trim() || undefined }, "Edit parameter description")}
		/>
	</label>

	<div>
		<p class="mb-1.5 text-xs font-medium text-muted-foreground">Schema</p>
		<SchemaValueEditor
			value={parameter.value}
			documentId={parameter.documentId}
			onChange={(next, label) => update({ value: next }, label ?? "Edit parameter schema")}
		/>
	</div>

	<button
		type="button"
		class="flex items-center gap-1.5 rounded-md border border-destructive/40 px-2 py-1 text-xs text-destructive hover:bg-destructive/10"
		onclick={() => ws.deleteParameter(parameter.id)}
	>
		<Trash2 class="h-3.5 w-3.5" aria-hidden="true" /> Delete parameter
	</button>
</div>
