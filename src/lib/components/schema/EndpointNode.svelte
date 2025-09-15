<script lang="ts">
	import { Card, CardContent, CardHeader } from '$lib/components/ui/card';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Trash2, Settings } from 'lucide-svelte';
	import { removeSchema } from '$lib/stores/schema';
	
	interface EndpointNodeProps {
		id: string;
		method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
		path: string;
		summary?: string;
		description?: string;
		selected?: boolean;
	}
	
	let { id, method, path, summary, description, selected = false }: EndpointNodeProps = $props();
	
	const methodColors = {
		GET: 'bg-green-500 text-white',
		POST: 'bg-blue-500 text-white',
		PUT: 'bg-orange-500 text-white',
		PATCH: 'bg-yellow-500 text-white',
		DELETE: 'bg-red-500 text-white'
	};
</script>

<!-- Created endpoint node component for API operations -->
<Card class="w-64 hover:bg-accent/50 transition-colors group {selected ? 'ring-2 ring-primary' : ''}">
	<CardHeader class="p-3">
		<div class="flex items-center justify-between">
			<div class="flex items-center gap-2">
				<Badge class="text-xs font-mono {methodColors[method]}">{method}</Badge>
				<span class="font-medium text-sm">{path}</span>
			</div>
			
			<div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
				<Button variant="ghost" size="sm" class="w-6 h-6 p-0">
					<Settings class="w-3 h-3" />
				</Button>
				<Button 
					variant="ghost" 
					size="sm" 
					class="w-6 h-6 p-0 text-destructive"
					onclick={() => removeSchema(id)}
				>
					<Trash2 class="w-3 h-3" />
				</Button>
			</div>
		</div>
		
		{#if summary}
			<p class="text-xs font-medium text-foreground mt-1">{summary}</p>
		{/if}
		
		{#if description}
			<p class="text-xs text-muted-foreground mt-1">{description}</p>
		{/if}
	</CardHeader>
</Card>
