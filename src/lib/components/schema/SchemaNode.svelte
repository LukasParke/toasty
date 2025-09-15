<script lang="ts">
	import SchemaNode from './SchemaNode.svelte';
	import { Card, CardContent, CardHeader } from '$lib/components/ui/card';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { ChevronDown, ChevronRight, Trash2, Plus } from 'lucide-svelte';
	import { removeSchema } from '$lib/stores/schema';
	
	interface SchemaNodeProps {
		id: string;
		type: 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean' | 'enum';
		name: string;
		required?: boolean;
		description?: string;
		format?: string;
		children?: any[];
		expanded?: boolean;
		level?: number;
		selected?: boolean;
	}
	
	let { 
		id,
		type, 
		name, 
		required = false, 
		description = '', 
		format,
		children = [], 
		expanded = true,
		level = 0,
		selected = false
	}: SchemaNodeProps = $props();
	
	let isExpanded = $state(expanded);
	
	const typeColors = {
		object: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
		array: 'bg-green-500/10 text-green-600 border-green-500/20',
		string: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20',
		number: 'bg-purple-500/10 text-purple-600 border-purple-500/20',
		integer: 'bg-purple-500/10 text-purple-600 border-purple-500/20',
		boolean: 'bg-red-500/10 text-red-600 border-red-500/20',
		enum: 'bg-orange-500/10 text-orange-600 border-orange-500/20'
	};
	
	const hasChildren = children.length > 0;
</script>

<!-- Updated schema node with selection state and improved interactions -->
<div class="schema-node w-64" style="margin-left: {level * 20}px">
	<Card class="mb-2 hover:bg-accent/50 transition-colors group {selected ? 'ring-2 ring-primary' : ''}">
		<CardHeader class="p-3">
			<div class="flex items-center justify-between">
				<div class="flex items-center gap-2">
					{#if hasChildren}
						<Button
							variant="ghost"
							size="sm"
							class="w-6 h-6 p-0"
							onclick={() => isExpanded = !isExpanded}
						>
							{#if isExpanded}
								<ChevronDown class="w-3 h-3" />
							{:else}
								<ChevronRight class="w-3 h-3" />
							{/if}
						</Button>
					{:else}
						<div class="w-6"></div>
					{/if}
					
					<div class="flex items-center gap-2">
						<span class="font-medium text-sm">{name}</span>
						{#if required}
							<Badge variant="destructive" class="text-xs px-1 py-0">required</Badge>
						{/if}
						<Badge class="text-xs {typeColors[type]}">
							{format ? format : type}
						</Badge>
					</div>
				</div>
				
				<div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
					{#if type === 'object' || type === 'array'}
						<Button variant="ghost" size="sm" class="w-6 h-6 p-0">
							<Plus class="w-3 h-3" />
						</Button>
					{/if}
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
			
			{#if description}
				<p class="text-xs text-muted-foreground mt-1">{description}</p>
			{/if}
		</CardHeader>
		
		{#if hasChildren && isExpanded}
			<CardContent class="pt-0 pb-3">
				{#each children as child}
					<SchemaNode {...child} level={level + 1} />
				{/each}
			</CardContent>
		{/if}
	</Card>
</div>
