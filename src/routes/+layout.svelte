<script lang="ts">
	import '../app.css';
	import { ws } from '$lib/model/workspace.svelte';
	import { onMount } from 'svelte';

	let { children } = $props();

	onMount(() => {
		ws.loadLocal();
	});
</script>

<div class="min-h-screen bg-background text-foreground">
	{@render children()}
</div>
