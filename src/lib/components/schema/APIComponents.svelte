<script lang="ts">
	import { Card } from '$lib/components/ui/card';
	import { Badge } from '$lib/components/ui/badge';
	import { 
		Globe, 
		Send, 
		Download, 
		Upload, 
		Trash, 
		Settings,
		ArrowRight,
		Key,
		Shield,
		FileText
	} from 'lucide-svelte';
	
	const httpMethods = [
		{ method: 'GET', color: 'bg-green-500 text-white', icon: Download },
		{ method: 'POST', color: 'bg-blue-500 text-white', icon: Upload },
		{ method: 'PUT', color: 'bg-orange-500 text-white', icon: Send },
		{ method: 'PATCH', color: 'bg-yellow-500 text-white', icon: Settings },
		{ method: 'DELETE', color: 'bg-red-500 text-white', icon: Trash }
	];
	
	const apiComponents = [
		{
			type: 'parameter',
			icon: Key,
			label: 'Parameter',
			description: 'Query, path, or header parameter',
			color: 'bg-indigo-500/10 text-indigo-600 border-indigo-500/20'
		},
		{
			type: 'response',
			icon: ArrowRight,
			label: 'Response',
			description: 'HTTP response definition',
			color: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
		},
		{
			type: 'security',
			icon: Shield,
			label: 'Security',
			description: 'Authentication scheme',
			color: 'bg-rose-500/10 text-rose-600 border-rose-500/20'
		},
		{
			type: 'schema',
			icon: FileText,
			label: 'Schema',
			description: 'Reusable schema definition',
			color: 'bg-violet-500/10 text-violet-600 border-violet-500/20'
		}
	];
	
	function handleMethodDragStart(event: DragEvent, method: any) {
		if (event.dataTransfer) {
			event.dataTransfer.setData('api-method', method.method);
			event.dataTransfer.effectAllowed = 'copy';
		}
	}
	
	function handleComponentDragStart(event: DragEvent, component: any) {
		if (event.dataTransfer) {
			event.dataTransfer.setData('api-component', component.type);
			event.dataTransfer.effectAllowed = 'copy';
		}
	}
</script>

<div class="space-y-4">
	<div>
		<h3 class="text-sm font-semibold text-foreground mb-3">HTTP Methods</h3>
		<div class="space-y-2">
			{#each httpMethods as method}
				<Card 
					class="p-3 cursor-grab hover:bg-accent/50 transition-colors border-dashed"
					draggable="true"
					ondragstart={(e) => handleMethodDragStart(e, method)}
				>
					<div class="flex items-center gap-2">
						<Badge class="text-xs {method.color} font-mono">{method.method}</Badge>
						<method.icon class="w-4 h-4 text-muted-foreground" />
						<span class="text-xs font-medium">Endpoint</span>
					</div>
					<p class="text-xs text-muted-foreground mt-1">/{method.method.toLowerCase()}/resource</p>
				</Card>
			{/each}
		</div>
	</div>
	
	<div>
		<h3 class="text-sm font-semibold text-foreground mb-3">API Components</h3>
		<div class="space-y-2">
			{#each apiComponents as component}
				<Card 
					class="p-3 cursor-grab hover:bg-accent/50 transition-colors border-dashed"
					draggable="true"
					ondragstart={(e) => handleComponentDragStart(e, component)}
				>
					<div class="flex items-center gap-2 mb-1">
						<component.icon class="w-4 h-4 text-muted-foreground" />
						<span class="text-xs font-medium">{component.label}</span>
					</div>
					<p class="text-xs text-muted-foreground">{component.description}</p>
					<Badge class="text-xs mt-1 {component.color}">{component.type}</Badge>
				</Card>
			{/each}
		</div>
	</div>
</div>
