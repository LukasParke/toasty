<script lang="ts">
	import { ws } from '$lib/model/workspace.svelte'
	import { collectRefs } from '$lib/model/walk'
	import type { ContentState, EntityId, HttpMethod } from '$lib/model/types'
	import { METHOD_BADGE } from '$lib/ui/methods'
	import Crosshair from 'lucide-svelte/icons/crosshair'
import Minus from 'lucide-svelte/icons/minus'
import Plus from 'lucide-svelte/icons/plus'
import RotateCcw from 'lucide-svelte/icons/rotate-ccw'

	interface MapNode {
		id: EntityId
		label: string
		sub: string
		kind: 'component' | 'parameter' | 'operation' | 'external'
		method?: HttpMethod
		x: number
		y: number
	}

	interface MapEdge {
		from: EntityId
		to: EntityId
	}

	const NODE_W = 190
	const NODE_H = 40
	const COL_GAP = 90
	const ROW_GAP = 14

	let svg: SVGSVGElement
	let scale = $state(1)
	let tx = $state(0)
	let ty = $state(0)
	let hovered = $state<EntityId | null>(null)
	let wholeWorkspace = $state(false)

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

	function operationLabel(operationId: EntityId, state: ContentState): { label: string; method?: HttpMethod; pathId?: EntityId } | null {
		const operation = state.operations[operationId]
		if (!operation) return null
		const path = state.paths[operation.pathId]
		return { label: `${path?.path ?? '?'}`, method: operation.method, pathId: operation.pathId }
	}

	function refsInOperation(state: ContentState, operationId: EntityId): Set<EntityId> {
		const operation = state.operations[operationId]
		const refs = new Set<EntityId>()
		if (!operation) return refs
		for (const parameterId of operation.parameterIds) refs.add(parameterId)
		const scan = (value: { value: { kind: string; targetId?: string } }) => {
			if (value && value.value && typeof value.value === 'object' && 'kind' in value.value && value.value.kind === 'ref' && value.value.targetId) {
				if (state.components[value.value.targetId] || state.parameters[value.value.targetId]) refs.add(value.value.targetId)
			}
		}
		if (operation.requestBody) for (const media of Object.values(operation.requestBody.content)) scan(media)
		for (const response of operation.responses) for (const media of Object.values(response.content)) scan(media)
		return refs
	}

	const graph = $derived.by(() => {
		const state = content
		const nodes = new Map<EntityId, MapNode>()
		const edges: MapEdge[] = []
		const edgeSeen = new Set<string>()

		const includeEntity = (id: EntityId): boolean => {
			if (wholeWorkspace) return true
			const owner = state.components[id]?.documentId ?? state.parameters[id]?.documentId
			return owner === activeDocId
		}

		const addEdge = (from: EntityId, to: EntityId) => {
			const key = `${from}->${to}`
			if (edgeSeen.has(key) || from === to) return
			edgeSeen.add(key)
			edges.push({ from, to })
		}

		// operations (of active doc) and their outgoing edges
		for (const operation of Object.values(state.operations)) {
			const path = state.paths[operation.pathId]
			if (!path) continue
			if (!wholeWorkspace && path.documentId !== activeDocId) continue
			nodes.set(operation.id, {
				id: operation.id,
				label: `${path.path}`,
				sub: operation.summary ?? '',
				kind: 'operation',
				method: operation.method,
				x: 0,
				y: 0,
			})
			for (const target of refsInOperation(state, operation.id)) {
				addEdge(operation.id, target)
			}
		}

		// parameters (active doc + referenced)
		for (const parameter of Object.values(state.parameters)) {
			const reachable = [...nodes.values()].some((node) => edges.some((edge) => edge.from === node.id && edge.to === parameter.id))
			if (!includeEntity(parameter.id) && !reachable) continue
			nodes.set(parameter.id, {
				id: parameter.id,
				label: parameter.name,
				sub: `${parameter.in}${parameter.required ? ' · required' : ''}`,
				kind: 'parameter',
				x: 0,
				y: 0,
			})
			for (const target of collectRefs(parameter.value)) {
				if (state.components[target]) addEdge(parameter.id, target)
			}
		}

		// components (active doc + referenced from anywhere included)
		for (const component of Object.values(state.components)) {
			const reachable = edges.some((edge) => edge.to === component.id)
			if (!includeEntity(component.id) && !reachable) continue
			nodes.set(component.id, {
				id: component.id,
				label: component.name,
				sub: component.description?.split('\n')[0]?.slice(0, 40) ?? 'schema',
				kind: 'component',
				x: 0,
				y: 0,
			})
			for (const target of collectRefs(component.value)) {
				if (target === component.id) continue
				if (!state.components[target] && !state.parameters[target]) continue
				addEdge(component.id, target)
			}
		}

		// drop edges whose endpoints vanished from the filtered node set
		const liveEdges = edges.filter((edge) => nodes.has(edge.from) && nodes.has(edge.to))

		// layered layout: depth = longest chain of outgoing references (cycle-safe)
		const depth = new Map<EntityId, number>()
		const visiting = new Set<EntityId>()
		function depthOf(id: EntityId): number {
			if (depth.has(id)) return depth.get(id)!
			if (visiting.has(id)) return 0
			visiting.add(id)
			let value = 0
			for (const edge of liveEdges) {
				if (edge.from !== id) continue
				value = Math.max(value, depthOf(edge.to) + 1)
			}
			visiting.delete(id)
			depth.set(id, value)
			return value
		}
		for (const id of nodes.keys()) depthOf(id)

		// stack nodes per column, sorted by kind then label for stable order
		const columns = new Map<number, MapNode[]>()
		for (const node of nodes.values()) {
			node.x = (depth.get(node.id) ?? 0) * (NODE_W + COL_GAP)
			const column = columns.get(node.x) ?? []
			column.push(node)
			columns.set(node.x, column)
		}
		for (const column of columns.values()) {
			column.sort((a, b) => (a.kind === b.kind ? a.label.localeCompare(b.label) : a.kind.localeCompare(b.kind)))
			column.forEach((node, index) => {
				node.y = index * (NODE_H + ROW_GAP)
			})
		}

		return { nodes: [...nodes.values()], edges: liveEdges }
	})

	const bounds = $derived.by(() => {
		let maxX = 800
		let maxY = 600
		for (const node of graph.nodes) {
			maxX = Math.max(maxX, node.x + NODE_W)
			maxY = Math.max(maxY, node.y + NODE_H)
		}
		return { w: maxX + 60, h: maxY + 60 }
	})

	function fit() {
		if (!svg) return
		const rect = svg.getBoundingClientRect()
		scale = Math.min(rect.width / bounds.w, rect.height / bounds.h, 1.4)
		scale = Math.max(scale, 0.2)
		tx = (rect.width - bounds.w * scale) / 2
		ty = (rect.height - bounds.h * scale) / 2
	}

	$effect(() => {
		if (graph.nodes.length > 0) fit()
	})

	function zoom(factor: number) {
		if (!svg) return
		const rect = svg.getBoundingClientRect()
		const cx = rect.width / 2
		const cy = rect.height / 2
		tx = cx - (cx - tx) * factor
		ty = cy - (cy - ty) * factor
		scale = Math.min(2.5, Math.max(0.15, scale * factor))
	}

	function handleWheel(event: WheelEvent) {
		event.preventDefault()
		const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12
		const rect = svg.getBoundingClientRect()
		const mx = event.clientX - rect.left
		const my = event.clientY - rect.top
		tx = mx - (mx - tx) * factor
		ty = my - (my - ty) * factor
		scale = Math.min(2.5, Math.max(0.15, scale * factor))
	}

	let panning = $state(false)
	let panStart = $state({ x: 0, y: 0, tx: 0, ty: 0 })

	function startPan(event: PointerEvent) {
		// let node clicks pass through — panning is for the background only
		if ((event.target as Element).closest('g[role="button"]')) return
		panning = true
		panStart = { x: event.clientX, y: event.clientY, tx, ty }
		;(event.currentTarget as Element).setPointerCapture(event.pointerId)
	}
	function movePan(event: PointerEvent) {
		if (!panning) return
		tx = panStart.tx + (event.clientX - panStart.x)
		ty = panStart.ty + (event.clientY - panStart.y)
	}
	function endPan() {
		panning = false
	}

	const adjacent = $derived.by(() => {
		if (!hovered) return null
		const ids = new Set<EntityId>([hovered])
		for (const edge of graph.edges) {
			if (edge.from === hovered) ids.add(edge.to)
			if (edge.to === hovered) ids.add(edge.from)
		}
		return ids
	})

	function edgeActive(edge: MapEdge): boolean {
		if (!hovered) return true
		return edge.from === hovered || edge.to === hovered
	}

	function openNode(id: EntityId) {
		ws.openEntity(id)
	}

	const kindAccent: Record<MapNode['kind'], string> = {
		component: 'stroke-primary fill-primary/15',
		parameter: 'stroke-cyan-500 fill-cyan-500/10',
		operation: 'stroke-emerald-500 fill-emerald-500/10',
		external: 'stroke-muted-foreground fill-muted/30',
	}
</script>

<div class="relative h-full w-full overflow-hidden bg-background">
	<svg
		bind:this={svg}
		class="h-full w-full cursor-grab active:cursor-grabbing"
		role="img"
		aria-label="Schema relationship map"
		onwheel={handleWheel}
		onpointerdown={startPan}
		onpointermove={movePan}
		onpointerup={endPan}
		onpointercancel={endPan}
	>
		<defs>
			<marker id="map-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
				<path d="M0,0 L10,5 L0,10 z" class="fill-muted-foreground" />
			</marker>
			<marker id="map-arrow-hot" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
				<path d="M0,0 L10,5 L0,10 z" class="fill-primary" />
			</marker>
		</defs>
		<g transform="translate({tx} {ty}) scale({scale})">
			{#each graph.edges as edge, index (index)}
				{@const from = graph.nodes.find((node) => node.id === edge.from)}
				{@const to = graph.nodes.find((node) => node.id === edge.to)}
				{#if from && to}
					<path
						d="M {from.x + NODE_W} {from.y + NODE_H / 2} C {from.x + NODE_W + COL_GAP / 2} {from.y + NODE_H / 2}, {to.x - COL_GAP / 2} {to.y + NODE_H / 2}, {to.x} {to.y + NODE_H / 2}"
						class="fill-none {edgeActive(edge) ? 'stroke-primary/70' : 'stroke-border/40'}"
						stroke-width={edgeActive(edge) ? 1.8 : 1}
						marker-end="url(#{edgeActive(edge) ? 'map-arrow-hot' : 'map-arrow'})"
					/>
				{/if}
			{/each}

			{#each graph.nodes as node (node.id)}
				{@const dim = adjacent !== null && !adjacent.has(node.id)}
				<g
					class="cursor-pointer {dim ? 'opacity-30' : ''}"
					onclick={() => openNode(node.id)}
					onmouseenter={() => (hovered = node.id)}
					onmouseleave={() => (hovered = null)}
					role="button"
					tabindex="-1"
					aria-label="{node.kind}: {node.label}"
				>
					<rect
						x={node.x}
						y={node.y}
						width={NODE_W}
						height={NODE_H}
						rx="8"
						class="{kindAccent[node.kind]} {hovered === node.id ? 'stroke-2' : ''}"
						stroke-width="1.5"
					/>
					{#if node.method}
						<rect x={node.x + 8} y={node.y + 10} width={34} height={20} rx="4" class="fill-background/60" />
						<text x={node.x + 25} y={node.y + 24} text-anchor="middle" class="fill-current text-[9px] font-bold uppercase" style="fill: rgb(16 185 129)">{node.method.slice(0, 4)}</text>
					{/if}
					<text x={node.x + (node.method ? 50 : 12)} y={node.y + 17} class="fill-foreground text-[11px] font-semibold">
						{node.label.length > 22 ? node.label.slice(0, 21) + '…' : node.label}
					</text>
					<text x={node.x + (node.method ? 50 : 12)} y={node.y + 31} class="fill-muted-foreground text-[9px]">
						{node.sub.length > 30 ? node.sub.slice(0, 29) + '…' : node.sub}
					</text>
				</g>
			{/each}
		</g>
	</svg>

	<!-- controls -->
	<div class="absolute right-3 top-3 flex flex-col gap-1">
		<button type="button" class="rounded-md border border-border bg-card p-1.5 text-muted-foreground shadow-sm hover:text-foreground" onclick={() => zoom(1.25)} aria-label="Zoom in"><Plus class="h-4 w-4" aria-hidden="true" /></button>
		<button type="button" class="rounded-md border border-border bg-card p-1.5 text-muted-foreground shadow-sm hover:text-foreground" onclick={() => zoom(0.8)} aria-label="Zoom out"><Minus class="h-4 w-4" aria-hidden="true" /></button>
		<button type="button" class="rounded-md border border-border bg-card p-1.5 text-muted-foreground shadow-sm hover:text-foreground" onclick={fit} aria-label="Fit to view"><Crosshair class="h-4 w-4" aria-hidden="true" /></button>
		<button
			type="button"
			class="rounded-md border p-1.5 shadow-sm text-xs {wholeWorkspace ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card text-muted-foreground hover:text-foreground'}"
			onclick={() => (wholeWorkspace = !wholeWorkspace)}
			aria-pressed={wholeWorkspace}
			title="Show every document, not just the active one"
		>
			all
		</button>
	</div>

	{#if graph.nodes.length === 0}
		<div class="pointer-events-none absolute inset-0 flex items-center justify-center">
			<p class="rounded-lg border border-border bg-card/90 px-4 py-3 text-sm text-muted-foreground">
				Nothing to wire yet — add schemas and link them into operations. <RotateCcw class="inline h-3.5 w-3.5" aria-hidden="true" />
			</p>
		</div>
	{/if}

	<div class="absolute bottom-3 left-3 flex items-center gap-3 rounded-md border border-border bg-card/90 px-3 py-1.5 text-[10px] text-muted-foreground shadow-sm">
		<span class="flex items-center gap-1"><span class="inline-block h-2.5 w-2.5 rounded-sm border border-emerald-500 bg-emerald-500/20"></span> operations</span>
		<span class="flex items-center gap-1"><span class="inline-block h-2.5 w-2.5 rounded-sm border border-primary bg-primary/20"></span> schemas</span>
		<span class="flex items-center gap-1"><span class="inline-block h-2.5 w-2.5 rounded-sm border border-cyan-500 bg-cyan-500/20"></span> parameters</span>
		<span class="ml-1">scroll = zoom · drag = pan · click = open</span>
	</div>
</div>
