<script lang="ts">
	import '../app.css';
	
	let { children } = $props();
</script>

<!-- Added dark class to html for dark mode as primary theme -->
<div class="dark min-h-screen bg-background text-foreground">
	{@render children()}
</div>
