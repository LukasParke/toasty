<script lang="ts">
	import X from 'lucide-svelte/icons/x'
import GripVertical from 'lucide-svelte/icons/grip-vertical'
import ArrowUpRight from 'lucide-svelte/icons/arrow-up-right'
	import RefPicker from "./RefPicker.svelte"
	import SchemaValueEditor from "./SchemaValueEditor.svelte"
	import { ws } from "$lib/model/workspace.svelte"
	import type { SchemaValue, ObjectProperty } from "$lib/model/types"
	import { VERSION_CONFIGS } from "$lib/openapi/versions"
	import { migrateKind, type KindTag } from "$lib/model/migrate"

	let {
		value,
		onChange,
		documentId,
		depth = 0,
	}: {
		value: SchemaValue
		onChange: (next: SchemaValue, label?: string) => void
		documentId: string
		depth?: number
	} = $props()

	const inputCls = "h-7 w-full min-w-0 rounded border border-input bg-background px-2 text-xs outline-none focus-visible:border-ring"
	const cellCls = "flex flex-col gap-1"

	let showDetails = $state(false)
	let dragIndex = $state<number | null>(null)

	let entityHover: "container" | number | null = $state(null)

	function entityNameOf(entityId: string): string {
		return ws.components[entityId]?.name ?? ws.parameters[entityId]?.name ?? "linked"
	}

	/** Drops a dragged schema/parameter onto the object body as a linked property. */
	function appendRefProperty(entityId: string) {
		if (value.kind !== "object" || !entityId) return
		const base = entityNameOf(entityId).replace(/[^A-Za-z0-9_]/g, "") || "ref"
		const name = uniquePropertyName(value.properties, base.charAt(0).toLowerCase() + base.slice(1))
		const property: ObjectProperty = { id: crypto.randomUUID(), name, required: false, value: { kind: "ref", targetId: entityId } }
		onChange({ ...value, properties: [...value.properties, property] }, `Link ${property.name}`)
	}

	/** Drops a dragged schema/parameter onto one property row, replacing its value with a link. */
	function replacePropertyWithEntity(index: number, entityId: string) {
		if (!entityId) return
		changePropertyValue(index, { kind: "ref", targetId: entityId }, "Link reference")
	}

	function handleRowKeydown(event: KeyboardEvent, index: number) {
		if (!event.altKey || value.kind !== "object") return
		if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return
		event.preventDefault()
		const target = index + (event.key === "ArrowUp" ? -1 : 1)
		if (target < 0 || target >= value.properties.length) return
		const properties = [...value.properties]
		const [moved] = properties.splice(index, 1)
		properties.splice(target, 0, moved)
		onChange({ ...value, properties }, "Reorder properties")
	}

	const KIND_LABELS: Record<KindTag, string> = {
		ref: "$ref", string: "string", integer: "integer", number: "number", boolean: "boolean",
		null: "null", enum: "enum", array: "array", object: "object",
		oneOf: "oneOf", anyOf: "anyOf", allOf: "allOf", not: "not",
	}

	function kindTagOf(current: SchemaValue): KindTag {
		if (current.kind === "number") return current.integer ? "integer" : "number"
		return current.kind
	}

	function metaOf(current: SchemaValue) {
		return {
			title: current.title,
			description: current.description,
			deprecated: current.deprecated,
			readOnly: current.readOnly,
			writeOnly: current.writeOnly,
			example: current.example,
			default: current.default,
		}
	}

	function switchKind(kind: KindTag) {
		if (kind === kindTagOf(value)) return
		onChange(migrateKind(value, kind), `Change type to ${kind}`)
	}

	function patch(partial: Partial<SchemaValue>, label: string) {
		onChange({ ...value, ...partial } as SchemaValue, label)
	}

	function patchConstraints(constraints: Record<string, unknown>, label: string) {
		if (value.kind !== "string" && value.kind !== "number" && value.kind !== "array" && value.kind !== "object") return
		onChange({ ...value, constraints: { ...(value.constraints ?? {}), ...constraints } } as SchemaValue, label)
	}

	function constraintValue(key: string): string {
		if (!("constraints" in value) || !value.constraints) return ""
		const raw = (value.constraints as Record<string, unknown>)[key]
		return raw === undefined || raw === null ? "" : String(raw)
	}

	function constraintNumber(key: string) {
		return (event: Event) => {
			const raw = (event.currentTarget as HTMLInputElement).value
			const parsed = raw === "" ? undefined : Number(raw)
			patchConstraints({ [key]: parsed === undefined || Number.isNaN(parsed) ? undefined : parsed }, `Set ${key}`)
		}
	}

	function constraintText(key: string) {
		return (event: Event) => {
			const raw = (event.currentTarget as HTMLInputElement).value
			patchConstraints({ [key]: raw === "" ? undefined : raw }, `Set ${key}`)
		}
	}

	const formats = $derived.by<string[]>(() => {
		const config = VERSION_CONFIGS[ws.documents[documentId]?.openApiVersion ?? "3.1.0"]
		if (value.kind === "string") return config.formats.string ?? []
		if (value.kind === "number") return config.formats[value.integer ? "integer" : "number"] ?? []
		return []
	})

	// ---- object properties -------------------------------------------------

	function addProperty() {
		if (value.kind !== "object") return
		const property: ObjectProperty = { id: crypto.randomUUID(), name: uniquePropertyName(value.properties), required: false, value: { kind: "string" } }
		onChange({ ...value, properties: [...value.properties, property] }, `Add property ${property.name}`)
	}

	function uniquePropertyName(properties: ObjectProperty[], base?: string): string {
		const stem = base && base.trim() ? base.trim() : ""
		if (stem && !properties.some((property) => property.name === stem)) return stem
		const prefix = stem || "field"
		const taken = new Set(properties.map((property) => property.name))
		let index = properties.length + 1
		while (taken.has(`${prefix}${index}`)) index += 1
		return `${prefix}${index}`
	}
	function renameProperty(index: number, name: string) {
		if (value.kind !== "object") return
		const properties = value.properties.map((property, i) => (i === index ? { ...property, name } : property))
		onChange({ ...value, properties }, "Rename property")
	}

	function toggleRequired(index: number) {
		if (value.kind !== "object") return
		const properties = value.properties.map((property, i) => (i === index ? { ...property, required: !property.required } : property))
		onChange({ ...value, properties }, "Toggle required")
	}

	function changePropertyValue(index: number, next: SchemaValue, label?: string) {
		if (value.kind !== "object") return
		const properties = value.properties.map((property, i) => (i === index ? { ...property, value: next } : property))
		onChange({ ...value, properties }, label ?? "Edit property")
	}

	function removeProperty(index: number) {
		if (value.kind !== "object") return
		const removed = value.properties[index]
		onChange({ ...value, properties: value.properties.filter((_, i) => i !== index) }, `Remove property ${removed.name}`)
	}

	function handlePropertyDrop(targetIndex: number) {
		if (dragIndex === null || dragIndex === targetIndex || value.kind !== "object") return
		const properties = [...value.properties]
		const [moved] = properties.splice(dragIndex, 1)
		properties.splice(targetIndex, 0, moved)
		dragIndex = null
		onChange({ ...value, properties }, "Reorder properties")
	}

	// ---- composition / enum / additional -----------------------------------

	function addOption() {
		if (value.kind !== "oneOf" && value.kind !== "anyOf" && value.kind !== "allOf") return
		onChange({ ...value, options: [...value.options, { kind: "string" }] }, `Add ${value.kind} option`)
	}

	function changeOption(index: number, next: SchemaValue, label?: string) {
		if (value.kind !== "oneOf" && value.kind !== "anyOf" && value.kind !== "allOf") return
		onChange({ ...value, options: value.options.map((option, i) => (i === index ? next : option)) }, label ?? "Edit option")
	}

	function removeOption(index: number) {
		if (value.kind !== "oneOf" && value.kind !== "anyOf" && value.kind !== "allOf") return
		onChange({ ...value, options: value.options.filter((_, i) => i !== index) }, "Remove option")
	}

	function setEnumValue(index: number, raw: string) {
		if (value.kind !== "enum") return
		const parsed = parseScalar(raw)
		onChange({ ...value, values: value.values.map((entry, i) => (i === index ? parsed : entry)) }, "Edit enum value")
	}

	function addEnumValue() {
		if (value.kind !== "enum") return
		onChange({ ...value, values: [...value.values, ""] }, "Add enum value")
	}

	function removeEnumValue(index: number) {
		if (value.kind !== "enum") return
		onChange({ ...value, values: value.values.filter((_, i) => i !== index) }, "Remove enum value")
	}

	function parseScalar(raw: string): string | number | boolean | null {
		if (raw === "null") return null
		if (raw === "true") return true
		if (raw === "false") return false
		const numeric = Number(raw)
		if (raw.trim() !== "" && !Number.isNaN(numeric)) return numeric
		return raw
	}

	function handleEntityDrop(event: DragEvent) {
		event.preventDefault()
		event.stopPropagation()
		const entityId = event.dataTransfer?.getData("application/x-toasty-entity")
		if (!entityId) return
		onChange({ ...metaOf(value), kind: "ref", targetId: entityId }, "Link reference")
	}

	const acceptsEntityDrop = $derived(typeof document !== "undefined")

	function uniqueComponentName(base: string): string {
		const taken = new Set(Object.values(ws.components).map((component) => component.name))
		if (!taken.has(base)) return base
		let index = 2
		while (taken.has(`${base}${index}`)) index += 1
		return `${base}${index}`
	}

	/** Extracts an inline value into a named component and links it back by reference. */
	function extractValue(current: SchemaValue, label: string, replace: (next: SchemaValue) => void) {
		if (current.kind === "ref") return
		const baseName = (current.title ?? label ?? "Schema").replace(/[^A-Za-z0-9_]/g, "") || "Schema"
		const name = uniqueComponentName(baseName.charAt(0).toUpperCase() + baseName.slice(1))
		const id = ws.addComponent(documentId, name, $state.snapshot(current) as SchemaValue)
		ws.flush()
		replace({ ...metaOf(current), kind: "ref", targetId: id })
	}

	/** Replaces a reference with a private deep copy of its target. */
	function inlineRef(current: SchemaValue, replace: (next: SchemaValue) => void) {
		if (current.kind !== "ref" || !current.targetId) return
		const target = ws.components[current.targetId] ?? ws.parameters[current.targetId]
		if (!target) return
		const copy = $state.snapshot((target as { value: SchemaValue }).value) as SchemaValue
		replace({ ...metaOf(current), ...copy })
	}
</script>


<div
	class="rounded-md border border-border/60 bg-card/40 p-2" role="group"
	ondragover={(event) => { if (acceptsEntityDrop && event.dataTransfer?.types.includes("application/x-toasty-entity")) event.preventDefault() }}
	ondrop={handleEntityDrop}
>
	<!-- kind + summary row -->
	<div class="flex items-center gap-1.5">
		<select
			class="h-7 shrink-0 rounded border border-input bg-background px-1 font-mono text-xs outline-none"
			value={kindTagOf(value)}
			onchange={(event) => switchKind((event.currentTarget as HTMLSelectElement).value as KindTag)}
		>
			{#each Object.entries(KIND_LABELS) as [tag, label] (tag)}
				<option value={tag}>{label}</option>
			{/each}
		</select>

		{#if value.kind === "ref"}
			<RefPicker
				{documentId}
				selectedId={value.targetId || null}
				unresolvedPointer={value.unresolvedPointer ?? null}
				onSelect={(targetId) => onChange({ ...metaOf(value), kind: "ref", targetId }, "Link reference")}
				onClear={() => onChange({ ...metaOf(value), kind: "object", properties: [] }, "Unlink reference")}
			/>
				{#if value.targetId && (ws.components[value.targetId] || ws.parameters[value.targetId])}
					<button type="button" class="shrink-0 rounded px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground" title="Replace reference with an inline copy" onclick={() => inlineRef(value, (next) => onChange(next, "Inline reference"))}>
						inline
					</button>
				{/if}
		{:else if value.kind === "enum"}
			<span class="text-[10px] text-muted-foreground">{value.values.length} values</span>
		{:else if value.kind === "object"}
			<span class="text-[10px] text-muted-foreground">{value.properties.length} properties</span>
		{:else if value.kind === "oneOf" || value.kind === "anyOf" || value.kind === "allOf"}
			<span class="text-[10px] text-muted-foreground">{value.options.length} options</span>
		{/if}

		<button
			type="button"
			class="ml-auto shrink-0 rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wide {showDetails ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-accent'}"
			onclick={() => (showDetails = !showDetails)}
		>
			details
		</button>
	</div>

	<!-- details / meta -->
	{#if showDetails}
		<div class="mt-2 grid grid-cols-2 gap-2 rounded border border-border/50 p-2">
			<label class={cellCls}>
				<span class="text-[10px] uppercase tracking-wide text-muted-foreground">Title</span>
				<input class={inputCls} value={value.title ?? ""} oninput={(e) => patch({ title: (e.currentTarget as HTMLInputElement).value || undefined }, "Set title")} />
			</label>
			<label class={cellCls}>
				<span class="text-[10px] uppercase tracking-wide text-muted-foreground">Default</span>
				<input class={inputCls} value={value.default === undefined ? "" : String(value.default)} oninput={(e) => { const raw = (e.currentTarget as HTMLInputElement).value; patch({ default: raw === "" ? undefined : parseScalar(raw) }, "Set default") }} />
			</label>
			<label class={cellCls}>
				<span class="text-[10px] uppercase tracking-wide text-muted-foreground">Example</span>
				<input class={inputCls} value={value.example === undefined ? "" : String(value.example)} oninput={(e) => { const raw = (e.currentTarget as HTMLInputElement).value; patch({ example: raw === "" ? undefined : parseScalar(raw) }, "Set example") }} />
			</label>
			<div class="col-span-2 flex flex-wrap gap-3 text-xs">
				<label class="flex items-center gap-1"><input type="checkbox" checked={value.deprecated ?? false} onchange={() => patch({ deprecated: !(value.deprecated ?? false) }, "Toggle deprecated")} /> deprecated</label>
				<label class="flex items-center gap-1"><input type="checkbox" checked={value.readOnly ?? false} onchange={() => patch({ readOnly: !(value.readOnly ?? false) }, "Toggle readOnly")} /> read-only</label>
				<label class="flex items-center gap-1"><input type="checkbox" checked={value.writeOnly ?? false} onchange={() => patch({ writeOnly: !(value.writeOnly ?? false) }, "Toggle writeOnly")} /> write-only</label>
			</div>
			<label class={`${cellCls} col-span-2`}>
				<span class="text-[10px] uppercase tracking-wide text-muted-foreground">Description</span>
				<textarea class="{inputCls} h-14 resize-y" value={value.description ?? ""} oninput={(e) => patch({ description: (e.currentTarget as HTMLTextAreaElement).value || undefined }, "Set description")}></textarea>
			</label>
		</div>
	{/if}

	<!-- kind-specific bodies -->
	{#if value.kind === "string"}
		<div class="mt-2 grid grid-cols-4 gap-2">
			<label class={cellCls}>
				<span class="text-[10px] uppercase tracking-wide text-muted-foreground">Format</span>
				<select class="h-7 rounded border border-input bg-background px-1 text-xs" value={constraintValue("format")} onchange={(e) => patchConstraints({ format: (e.currentTarget as HTMLSelectElement).value || undefined }, "Set format")}>
					<option value="">—</option>
					{#each formats as format (format)}
						<option value={format}>{format}</option>
					{/each}
				</select>
			</label>
			<label class={cellCls}>
				<span class="text-[10px] uppercase tracking-wide text-muted-foreground">Min length</span>
				<input type="number" class={inputCls} value={constraintValue("minLength")} oninput={constraintNumber("minLength")} />
			</label>
			<label class={cellCls}>
				<span class="text-[10px] uppercase tracking-wide text-muted-foreground">Max length</span>
				<input type="number" class={inputCls} value={constraintValue("maxLength")} oninput={constraintNumber("maxLength")} />
			</label>
			<label class={cellCls}>
				<span class="text-[10px] uppercase tracking-wide text-muted-foreground">Pattern</span>
				<input class={`${inputCls} font-mono`} placeholder="^…$" value={constraintValue("pattern")} oninput={constraintText("pattern")} />
			</label>
		</div>
	{:else if value.kind === "number"}
		<div class="mt-2 grid grid-cols-5 gap-2">
			<label class={cellCls}>
				<span class="text-[10px] uppercase tracking-wide text-muted-foreground">Format</span>
				<select class="h-7 rounded border border-input bg-background px-1 text-xs" value={constraintValue("format")} onchange={(e) => patchConstraints({ format: (e.currentTarget as HTMLSelectElement).value || undefined }, "Set format")}>
					<option value="">—</option>
					{#each formats as format (format)}
						<option value={format}>{format}</option>
					{/each}
				</select>
			</label>
			<label class={cellCls}>
				<span class="text-[10px] uppercase tracking-wide text-muted-foreground">Minimum</span>
				<input type="number" class={inputCls} value={constraintValue("minimum")} oninput={constraintNumber("minimum")} />
			</label>
			<label class={cellCls}>
				<span class="text-[10px] uppercase tracking-wide text-muted-foreground">Maximum</span>
				<input type="number" class={inputCls} value={constraintValue("maximum")} oninput={constraintNumber("maximum")} />
			</label>
			<label class={cellCls}>
				<span class="text-[10px] uppercase tracking-wide text-muted-foreground">Excl. min</span>
				<input type="number" class={inputCls} value={constraintValue("exclusiveMinimum")} oninput={constraintNumber("exclusiveMinimum")} />
			</label>
			<label class={cellCls}>
				<span class="text-[10px] uppercase tracking-wide text-muted-foreground">Excl. max</span>
				<input type="number" class={inputCls} value={constraintValue("exclusiveMaximum")} oninput={constraintNumber("exclusiveMaximum")} />
			</label>
		</div>
	{:else if value.kind === "enum"}
		<div class="mt-2 space-y-1">
			{#each value.values as entry, index (index)}
				<div class="flex items-center gap-1.5">
					<input class={inputCls} value={entry === null ? "null" : String(entry)} oninput={(e) => setEnumValue(index, (e.currentTarget as HTMLInputElement).value)} placeholder="null · true · 42 · text" title="Typed as written: null, true/false, numbers, otherwise a string" aria-label="Enum value" />
					<button type="button" class="rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground" onclick={() => removeEnumValue(index)}><X class="h-3 w-3" aria-hidden="true" /></button>
				</div>
			{/each}
			<button type="button" class="text-xs text-primary hover:underline" onclick={addEnumValue}>+ value</button>
		</div>
	{:else if value.kind === "array"}
		<div class="mt-2 space-y-2">
			<div class="grid grid-cols-3 gap-2">
				<label class={cellCls}>
					<span class="text-[10px] uppercase tracking-wide text-muted-foreground">Min items</span>
					<input type="number" class={inputCls} value={constraintValue("minItems")} oninput={constraintNumber("minItems")} />
				</label>
				<label class={cellCls}>
					<span class="text-[10px] uppercase tracking-wide text-muted-foreground">Max items</span>
					<input type="number" class={inputCls} value={constraintValue("maxItems")} oninput={constraintNumber("maxItems")} />
				</label>
				<label class="flex items-end gap-1 pb-1 text-xs">
					<input type="checkbox" checked={value.constraints?.uniqueItems ?? false} onchange={() => patchConstraints({ uniqueItems: !(value.constraints?.uniqueItems ?? false) }, "Toggle uniqueItems")} /> unique
				</label>
			</div>
			<div>
				<p class="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">Items</p>
				{#if value.items}
					<SchemaValueEditor value={value.items} onChange={(next, label) => patch({ items: next }, label ?? "Edit items")} {documentId} depth={depth + 1} />
					<button type="button" class="w-full rounded border border-dashed border-border py-1.5 text-xs text-muted-foreground hover:border-ring hover:text-foreground" onclick={() => patch({ items: { kind: "string" } }, "Set item type")}>
						Set item schema…
					</button>
				{/if}
			</div>
		</div>
	{:else if value.kind === "object"}
		<div
			class="mt-2 space-y-1.5 rounded-md p-0.5 {entityHover === 'container' ? 'ring-2 ring-primary/50 bg-primary/5' : ''}"
			role="list"
			aria-label="Object properties"
			ondragover={(event) => { if (event.dataTransfer?.types.includes("application/x-toasty-entity")) { event.preventDefault(); entityHover = "container" } }}
			ondragleave={() => { if (entityHover === "container") entityHover = null }}
			ondrop={(event) => { event.stopPropagation(); const id = event.dataTransfer?.getData("application/x-toasty-entity"); entityHover = null; if (id) appendRefProperty(id) }}
		>
			{#each value.properties as property, index (property.id)}
				{@const nested = property.value}
				<div
					class="rounded border {entityHover === index ? 'border-primary bg-primary/10' : 'border-border/40 bg-background/40'}"
					role="listitem"
					tabindex="0"
					aria-label="Property {property.name}, Alt plus arrow keys to reorder"
					draggable="true"
					ondragstart={() => (dragIndex = index)}
					ondragover={(event) => { if (event.dataTransfer?.types.includes("application/x-toasty-entity")) { event.preventDefault(); event.stopPropagation(); entityHover = index } else if (dragIndex !== null) { event.preventDefault() } }}
					ondragleave={() => { if (entityHover === index) entityHover = null }}
					ondrop={(event) => { event.stopPropagation(); const id = event.dataTransfer?.getData("application/x-toasty-entity"); entityHover = null; if (id) replacePropertyWithEntity(index, id); else handlePropertyDrop(index) }}
					onkeydown={(event) => handleRowKeydown(event, index)}
				>
					<div class="flex items-center gap-1.5 px-1.5 py-1">
						<span class="cursor-grab select-none text-muted-foreground" title="Drag to reorder" aria-hidden="true"><GripVertical class="h-3 w-3" /></span>
						<input class={`${inputCls} max-w-36 font-mono`} placeholder="name" aria-label={`Property ${property.name}`} value={property.name} oninput={(e) => renameProperty(index, (e.currentTarget as HTMLInputElement).value)} />
						<label class="flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground" title="Required">
							<input type="checkbox" checked={property.required} onchange={() => toggleRequired(index)} /> req
						</label>
						<div class="min-w-0 flex-1">
							{#if nested.kind === "ref"}
								<RefPicker
									{documentId}
									selectedId={nested.targetId || null}
									unresolvedPointer={nested.unresolvedPointer ?? null}
									onSelect={(targetId) => changePropertyValue(index, { ...metaOf(nested), kind: "ref", targetId }, "Link reference")}
								/>
								{#if nested.targetId && (ws.components[nested.targetId] || ws.parameters[nested.targetId])}
									<button type="button" class="shrink-0 rounded px-1 py-0.5 text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground" title="Replace reference with an inline copy" onclick={() => inlineRef(nested, (next) => changePropertyValue(index, next, "Inline reference"))}>
										inline
									</button>
								{/if}
							{:else}
								<span class="font-mono text-xs">{nested.kind}{nested.kind === "number" ? (nested.integer ? " · int" : "") : ""}</span>
							{/if}
						</div>
						{#if nested.kind !== "ref"}
							<button type="button" class="shrink-0 rounded px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground" title="Extract into a named schema and link" onclick={() => extractValue(nested, property.name, (next) => changePropertyValue(index, next, "Extract schema"))}>
								<ArrowUpRight class="h-3.5 w-3.5" aria-hidden="true" />
							</button>
						{/if}
						<button type="button" class="shrink-0 rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground" onclick={() => removeProperty(index)}><X class="h-3 w-3" aria-hidden="true" /></button>
					</div>
					{#if nested.kind !== "ref" && nested.kind !== "string" && nested.kind !== "boolean" && nested.kind !== "null" && !(nested.kind === "number")}
						<div class="px-1.5 pb-1.5">
							<SchemaValueEditor value={nested} onChange={(next, label) => changePropertyValue(index, next, label)} {documentId} depth={depth + 1} />
						</div>
					{/if}
				</div>
			{/each}
			<button type="button" class="text-xs text-primary hover:underline" onclick={addProperty}>+ property</button>

			<div class="pt-1">
				<label class="flex items-center gap-2 text-xs text-muted-foreground">
					additionalProperties
					<select
						class="h-6 rounded border border-input bg-background px-1 text-xs"
						value={value.additionalProperties === undefined ? "" : typeof value.additionalProperties === "boolean" ? String(value.additionalProperties) : "schema"}
						onchange={(e) => {
							const selection = (e.currentTarget as HTMLSelectElement).value
							if (selection === "") patch({ additionalProperties: undefined }, "Clear additionalProperties")
							else if (selection === "true" || selection === "false") patch({ additionalProperties: selection === "true" }, "Set additionalProperties")
							else patch({ additionalProperties: { kind: "string" } }, "Set additionalProperties schema")
						}}
					>
						<option value="">—</option>
						<option value="true">true</option>
						<option value="false">false</option>
						<option value="schema">schema…</option>
					</select>
				</label>
				{#if value.additionalProperties && typeof value.additionalProperties !== "boolean"}
					<div class="mt-1.5">
						<SchemaValueEditor value={value.additionalProperties} onChange={(next) => patch({ additionalProperties: next }, "Edit additionalProperties")} {documentId} depth={depth + 1} />
					</div>
				{/if}
			</div>
		</div>
	{:else if value.kind === "oneOf" || value.kind === "anyOf" || value.kind === "allOf"}
		<div class="mt-2 space-y-1.5">
			{#each value.options as option, index (index)}
				<div class="flex items-start gap-1.5">
					<span class="pt-2 text-[10px] text-muted-foreground">{index + 1}</span>
					<div class="min-w-0 flex-1">
						<SchemaValueEditor value={option} onChange={(next, label) => changeOption(index, next, label)} {documentId} depth={depth + 1} />
					</div>
					<button type="button" class="mt-1 shrink-0 rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground" onclick={() => removeOption(index)}><X class="h-3 w-3" aria-hidden="true" /></button>
				</div>
			{/each}
			<button type="button" class="text-xs text-primary hover:underline" onclick={addOption}>+ option</button>
			{#if value.kind === "oneOf"}
				<label class="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
					discriminator
					<input class={`${inputCls} max-w-40 font-mono`} placeholder="propertyName" value={value.discriminator?.propertyName ?? ""} oninput={(e) => { const propertyName = (e.currentTarget as HTMLInputElement).value; patch({ discriminator: propertyName ? { propertyName, ...(value.discriminator?.mapping ?? {}) } : undefined }, "Set discriminator") }} />
				</label>
			{/if}
		</div>
	{:else if value.kind === "not"}
		<div class="mt-2">
			<SchemaValueEditor value={value.value} onChange={(next, label) => patch({ value: next }, label ?? "Edit not")} {documentId} depth={depth + 1} />
		</div>
	{/if}
</div>
