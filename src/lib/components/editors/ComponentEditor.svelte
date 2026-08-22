<script lang="ts">
	import X from 'lucide-svelte/icons/x'
import Trash2 from 'lucide-svelte/icons/trash-2'
	import { ws } from "$lib/model/workspace.svelte"
	import type { ComponentEntity } from "$lib/model/types"
	import SchemaValueEditor from "./SchemaValueEditor.svelte"

	let { component }: { component: ComponentEntity } = $props()

	const inputCls = "h-8 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring"

	const usages = $derived(ws.usageCount(component.id))
</script>

<div class="space-y-4">
	<div class="flex items-center gap-2">
		<input
			aria-label="Schema name"
			class={`${inputCls} max-w-64 font-mono font-medium`}
			value={component.name}
			onchange={(event) => {
				const name = (event.currentTarget as HTMLInputElement).value.trim()
				if (name && name !== component.name) ws.renameComponent(component.id, name)
			}}
		/>
		<span class="text-xs text-muted-foreground">#/components/schemas/{component.name}</span>
		<button
			type="button"
			class="ml-auto rounded-md border border-destructive/40 px-2 py-1 text-xs text-destructive hover:bg-destructive/10"
			onclick={() => {
				if (usages > 0 && !confirm(`"${component.name}" is referenced ${usages}×. Delete anyway? References will dangle.`)) return
				ws.deleteComponent(component.id)
			}}
		>
			<Trash2 class="h-3.5 w-3.5" aria-hidden="true" /> Delete
		</button>
	</div>

	<textarea
		class="h-16 w-full resize-y rounded-md border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus-visible:border-ring"
		placeholder="Description…"
		value={component.description ?? ""}
		onchange={(event) => {
			const description = (event.currentTarget as HTMLTextAreaElement).value.trim()
			ws.txn("Edit schema description", () => {
				ws.components = {
					...ws.components,
					[component.id]: { ...component, ...(description ? { description } : {}) },
				}
			})
		}}
	/>

	<SchemaValueEditor
		value={component.value}
		documentId={component.documentId}
		onChange={(next, label) => ws.setComponentValue(component.id, next, label ?? "Edit schema")}
	/>
</div>
