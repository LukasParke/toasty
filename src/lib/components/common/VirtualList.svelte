<script lang="ts" generics="Item extends { id: string }">
	import type { Snippet } from "svelte"

	let {
		items,
		itemHeight = 34,
		overscan = 8,
		class: className = "",
		row,
	}: {
		items: Item[]
		itemHeight?: number
		overscan?: number
		class?: string
		row: Snippet<[Item, number]>
	} = $props()

	let viewport: HTMLDivElement
	let scrollTop = $state(0)
	let viewportHeight = $state(320)

	const start = $derived(Math.max(0, Math.floor(scrollTop / itemHeight) - overscan))
	const end = $derived(Math.min(items.length, Math.ceil((scrollTop + viewportHeight) / itemHeight) + overscan))
	const visible = $derived(items.slice(start, end).map((item, index) => ({ item, index: start + index })))

	function handleScroll(event: Event) {
		scrollTop = (event.currentTarget as HTMLDivElement).scrollTop
	}
</script>

<div bind:this={viewport} bind:clientHeight={viewportHeight} class="overflow-y-auto {className}" onscroll={handleScroll}>
	<div class="relative w-full" style="height: {items.length * itemHeight}px">
		{#each visible as entry (entry.item.id)}
			<div class="absolute left-0 right-0" style="top: {entry.index * itemHeight}px; height: {itemHeight}px">
				{@render row(entry.item, entry.index)}
			</div>
		{/each}
	</div>
</div>
