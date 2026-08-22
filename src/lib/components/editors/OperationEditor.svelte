<script lang="ts">
	import X from 'lucide-svelte/icons/x'
	import { ws } from "$lib/model/workspace.svelte"
	import type { OperationEntity, ResponseEntry, SchemaValue } from "$lib/model/types"
	import SchemaValueEditor from "./SchemaValueEditor.svelte"
	import RefPicker from "./RefPicker.svelte"

	let { operation }: { operation: OperationEntity } = $props()

	const inputCls = "h-8 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring"
	const sectionCls = "rounded-lg border border-border/60 p-3"
	const headingCls = "mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground"

	const documentId = $derived(ws.paths[operation.pathId]?.documentId ?? "")

	const QUICK_STATUSES = ["200", "201", "204", "400", "401", "404", "4XX", "default"]

	function update(patch: Partial<OperationEntity>, label: string) {
		ws.updateOperation(operation.id, patch, label)
	}

	function setRequestBody(next: OperationEntity["requestBody"], label: string) {
		update({ requestBody: next ?? undefined }, label)
	}

	function updateResponse(responseId: string, patch: Partial<ResponseEntry>, label: string) {
		update(
			{ responses: operation.responses.map((response) => (response.id === responseId ? { ...response, ...patch } : response)) },
			label,
		)
	}

	function addResponse(status: string) {
		if (operation.responses.some((response) => response.status === status)) return
		update(
			{ responses: [...operation.responses, { id: crypto.randomUUID(), status, description: "", content: {} }] },
			`Add response ${status}`,
		)
	}

	function removeResponse(responseId: string) {
		update({ responses: operation.responses.filter((response) => response.id !== responseId) }, "Remove response")
	}

	function addMedia(slot: "requestBody" | ResponseEntry, mimeType: string) {
		const mime = mimeType.trim() || "application/json"
		if (slot === "requestBody") {
			if (!operation.requestBody) return
			setRequestBody({ ...operation.requestBody, content: { ...operation.requestBody.content, [mime]: { value: { kind: "ref", targetId: "" } } } }, `Add ${mime} request body`)
		} else {
			updateResponse(slot.id, { content: { ...slot.content, [mime]: { value: { kind: "ref", targetId: "" } } } }, `Add ${mime} to response`)
		}
	}

	function setMediaValue(slot: "requestBody" | ResponseEntry, mimeType: string, value: SchemaValue, label?: string) {
		if (slot === "requestBody") {
			if (!operation.requestBody) return
			setRequestBody({ ...operation.requestBody, content: { ...operation.requestBody.content, [mimeType]: { value } } }, label ?? "Edit request schema")
		} else {
			updateResponse(slot.id, { content: { ...slot.content, [mimeType]: { value } } }, label ?? "Edit response schema")
		}
	}

	function removeMedia(slot: "requestBody" | ResponseEntry, mimeType: string) {
		if (slot === "requestBody") {
			if (!operation.requestBody) return
			const content = { ...operation.requestBody.content }
			delete content[mimeType]
			setRequestBody({ ...operation.requestBody, content }, `Remove ${mimeType}`)
		} else {
			const content = { ...slot.content }
			delete content[mimeType]
			updateResponse(slot.id, { content }, `Remove ${mimeType}`)
		}
	}

	function handleEntityDropOnParameters(event: DragEvent) {
		event.preventDefault()
		const entityId = event.dataTransfer?.getData("application/x-toasty-entity")
		if (entityId && ws.parameters[entityId]) ws.attachParameter(operation.id, entityId)
	}
</script>

<div class="space-y-4">
	<!-- meta -->
	<div class="grid grid-cols-[1fr_220px] gap-2">
		<label class="block">
			<span class="mb-1 block text-xs font-medium text-muted-foreground">Summary</span>
			<input class={inputCls} value={operation.summary ?? ""} onchange={(e) => update({ summary: (e.currentTarget as HTMLInputElement).value.trim() || undefined }, "Set summary")} />
		</label>
		<label class="block">
			<span class="mb-1 block text-xs font-medium text-muted-foreground">operationId</span>
			<input class={`${inputCls} font-mono`} value={operation.operationId ?? ""} onchange={(e) => update({ operationId: (e.currentTarget as HTMLInputElement).value.trim() || undefined }, "Set operationId")} />
		</label>
	</div>
	<label class="block">
		<span class="mb-1 block text-xs font-medium text-muted-foreground">Description</span>
		<textarea class="h-16 w-full resize-y rounded-md border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus-visible:border-ring" value={operation.description ?? ""} onchange={(e) => update({ description: (e.currentTarget as HTMLTextAreaElement).value.trim() || undefined }, "Set description")} />
	</label>
	<div class="flex items-center gap-4">
		<label class="flex items-center gap-1.5 text-sm">
			<span class="text-xs font-medium text-muted-foreground">Tags</span>
			<input class={`${inputCls} h-7 max-w-56`} placeholder="comma,separated" value={operation.tags.join(", ")} onchange={(e) => update({ tags: (e.currentTarget as HTMLInputElement).value.split(",").map((tag) => tag.trim()).filter(Boolean) }, "Set tags")} />
		</label>
		<label class="flex items-center gap-1.5 text-sm">
			<input type="checkbox" checked={operation.deprecated} onchange={() => update({ deprecated: !operation.deprecated }, "Toggle deprecated")} /> deprecated
		</label>
	</div>

	<!-- parameters -->
	<section class={sectionCls} role="region" aria-label="Operation parameters" ondragover={(event) => { if (event.dataTransfer?.types.includes("application/x-toasty-entity")) event.preventDefault() }} ondrop={handleEntityDropOnParameters}>
		<h3 class={headingCls}>Parameters <span class="ml-1 font-normal normal-case">(drop a parameter here or attach below)</span></h3>
		{#if operation.parameterIds.length === 0}
			<p class="text-xs text-muted-foreground">No parameters.</p>
		{:else}
			<ul class="space-y-1">
				{#each operation.parameterIds as parameterId (parameterId)}
					{@const parameter = ws.parameters[parameterId]}
					<li class="flex items-center gap-2 rounded border border-border/50 px-2 py-1">
						{#if parameter}
							<button type="button" class="font-mono text-xs text-primary hover:underline" onclick={() => ws.openEntity(parameter.id)}>
								{parameter.name}
							</button>
							<span class="rounded bg-accent px-1.5 py-0.5 text-[10px] uppercase text-accent-foreground">{parameter.in}</span>
							<span class="text-[10px] text-muted-foreground">{parameter.required ? "required" : "optional"}</span>
						{:else}
							<span class="text-xs text-destructive">missing parameter</span>
						{/if}
						<button type="button" class="ml-auto rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground" onclick={() => ws.detachParameter(operation.id, parameterId)}><X class="h-3 w-3" aria-hidden="true" /></button>
					</li>
				{/each}
			</ul>
		{/if}
		<div class="mt-2 flex items-center gap-2">
			<RefPicker targetKind="parameter" {documentId} selectedId={null} onSelect={(targetId) => ws.attachParameter(operation.id, targetId)} />
			<span class="text-[10px] text-muted-foreground">attach existing</span>
		</div>
	</section>

	<!-- request body -->
	<section class={sectionCls}>
		<div class="flex items-center justify-between">
			<h3 class={headingCls}>Request body</h3>
			{#if operation.requestBody}
				<button type="button" class="rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground" onclick={() => setRequestBody(undefined, "Remove request body")}>remove</button>
			{:else}
				<button type="button" class="text-xs text-primary hover:underline" onclick={() => addMedia("requestBody", "application/json")}>+ add body</button>
			{/if}
		</div>
		{#if operation.requestBody}
			<div class="mb-2 flex items-center gap-4">
				<label class="flex items-center gap-1.5 text-sm">
					<input type="checkbox" checked={operation.requestBody.required} onchange={() => setRequestBody({ ...operation.requestBody!, required: !operation.requestBody!.required }, "Toggle body required")} /> required
				</label>
				<input class={`${inputCls} h-7 max-w-72`} placeholder="description…" value={operation.requestBody.description ?? ""} onchange={(e) => setRequestBody({ ...operation.requestBody!, description: (e.currentTarget as HTMLInputElement).value.trim() || undefined }, "Set body description")} />
			</div>
			{#each Object.entries(operation.requestBody.content) as [mimeType, media] (mimeType)}
				<div class="mb-2 rounded border border-border/50 p-2">
					<div class="mb-1.5 flex items-center gap-2">
						<span class="font-mono text-xs">{mimeType}</span>
						<button type="button" class="ml-auto rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground" onclick={() => removeMedia("requestBody", mimeType)}><X class="h-3 w-3" aria-hidden="true" /></button>
					</div>
					<SchemaValueEditor value={media.value} {documentId} onChange={(next, label) => setMediaValue("requestBody", mimeType, next, label)} />
				</div>
			{/each}
		{/if}
	</section>

	<!-- responses -->
	<section class={sectionCls}>
		<h3 class={headingCls}>Responses</h3>
		<div class="space-y-2">
			{#each operation.responses as response (response.id)}
				<div class="rounded border border-border/50 p-2">
					<div class="mb-1.5 flex items-center gap-2">
						<input class="h-7 w-20 rounded border border-input bg-background px-1.5 font-mono text-xs" value={response.status} onchange={(e) => updateResponse(response.id, { status: (e.currentTarget as HTMLInputElement).value.trim() || response.status }, "Rename response status")} />
						<input class={`${inputCls} h-7 max-w-64`} placeholder="description…" value={response.description ?? ""} onchange={(e) => updateResponse(response.id, { description: (e.currentTarget as HTMLInputElement).value.trim() || undefined }, "Set response description")} />
						<select class="h-7 rounded border border-input bg-background px-1 text-xs" value="" onchange={(e) => { const mime = (e.currentTarget as HTMLSelectElement).value; if (mime) addMedia(response, mime); e.currentTarget.value = "" }}>
							<option value="">+ content…</option>
							<option value="application/json">application/json</option>
							<option value="text/plain">text/plain</option>
							<option value="application/octet-stream">application/octet-stream</option>
						</select>
						<button type="button" class="ml-auto rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground" onclick={() => removeResponse(response.id)}><X class="h-3 w-3" aria-hidden="true" /></button>
					</div>
					{#each Object.entries(response.content) as [mimeType, media] (mimeType)}
						<div class="mt-1.5">
							<div class="mb-1 flex items-center gap-2">
								<span class="font-mono text-[10px] text-muted-foreground">{mimeType}</span>
								<button type="button" class="ml-auto rounded px-1 text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground" onclick={() => removeMedia(response, mimeType)}><X class="h-3 w-3" aria-hidden="true" /></button>
							</div>
							<SchemaValueEditor value={media.value} {documentId} onChange={(next, label) => setMediaValue(response, mimeType, next, label)} />
						</div>
					{/each}
				</div>
			{/each}
		</div>
		<div class="mt-2 flex flex-wrap gap-1.5">
			{#each QUICK_STATUSES as status (status)}
				{#if !operation.responses.some((response) => response.status === status)}
					<button type="button" class="rounded border border-border/60 px-2 py-0.5 font-mono text-xs text-muted-foreground hover:border-ring hover:text-foreground" onclick={() => addResponse(status)}>
						+{status}
					</button>
				{/if}
			{/each}
		</div>
	</section>
</div>
