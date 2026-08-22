<script lang="ts">
	import Sun from 'lucide-svelte/icons/sun'
import Moon from 'lucide-svelte/icons/moon'
;
	import { onMount } from 'svelte';

	let theme = $state<'dark' | 'light'>('dark');
	let mounted = $state(false);

	onMount(() => {
		try {
			const saved = localStorage.getItem('toasty.theme');
			if (saved === 'light' || saved === 'dark') theme = saved;
		} catch {
			/* storage unavailable — default stays */
		}
		mounted = true;
	});

	$effect(() => {
		if (!mounted) return;
		document.documentElement.classList.toggle('dark', theme === 'dark');
		try {
			localStorage.setItem('toasty.theme', theme);
		} catch {
			/* private mode — theme just won't persist */
		}
	});
</script>

<button
	type="button"
	class="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
	onclick={() => (theme = theme === 'dark' ? 'light' : 'dark')}
	aria-label={theme === 'dark' ? 'Switch to lightly buttered light mode' : 'Switch to midnight toaster dark mode'}
	title={theme === 'dark' ? 'Lightly buttered mode' : 'Midnight toaster mode'}
>
	{#if mounted && theme === 'dark'}
		<Sun class="h-4 w-4" aria-hidden="true" />
	{:else}
		<Moon class="h-4 w-4" aria-hidden="true" />
	{/if}
</button>
