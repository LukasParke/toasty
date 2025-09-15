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
		FileText,
		Webhook,
		Link2,
		AlertTriangle
	} from 'lucide-svelte';
	import { schemaStore } from '$lib/stores/schema';
	import { getVersionConfig, isFeatureSupported } from '$lib/utils/openapi-versions';
	
	let versionConfig = $derived(getVersionConfig($schemaStore.openApiVersion));
	
	const httpMethods = [
		{ method: 'GET', color: 'bg-green-500 text-white', icon: Download },
		{ method: 'POST', color: 'bg-blue-500 text-white', icon: Upload },
		{ method: 'PUT', color: 'bg-orange-500 text-white', icon: Send },
		{ method: 'PATCH', color: 'bg-yellow-500 text-white', icon: Settings },
		{ method: 'DELETE', color: 'bg-red-500 text-white', icon: Trash }
	];
	
	const allApiComponents = [
		{
			type: 'parameter',
			icon: Key,
			label: 'Parameter',
			description: 'Query, path, or header parameter',
			color: 'bg-indigo-500/10 text-indigo-600 border-indigo-500/20',
			requiredFeature: null
		},
		{
			type: 'response',
			icon: ArrowRight,
			label: 'Response',
			description: 'HTTP response definition',
			color: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
			requiredFeature: null
		},
		{
			type: 'security',
			icon: Shield,
			label: 'Security',
			description: 'Authentication scheme',
			color: 'bg-rose-500/10 text-rose-600 border-rose-500/20',
			requiredFeature: null
		},
		{
			type: 'schema',
			icon: FileText,
			label: 'Schema',
			description: 'Reusable schema definition',
			color: 'bg-violet-500/10 text-violet-600 border-violet-500/20',
			requiredFeature: null
		},
		{
			type: 'callback',
			icon: Webhook,
			label: 'Callback',
			description: 'Callback definition (3.0+)',
			color: 'bg-teal-500/10 text-teal-600 border-teal-500/20',
			requiredFeature: 'callbacks'
		},
		{
			type: 'link',
			icon: Link2,
			label: 'Link',
			description: 'Response link (3.0+)',
			color: 'bg-pink-500/10 text-pink-600 border-pink-500/20',
			requiredFeature: 'links'
		},
		{
			type: 'webhook',
			icon: Webhook,
			label: 'Webhook',
			description: 'Webhook definition (3.1.0 only)',
			color: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
			requiredFeature: 'webhooks'
		}
	];
	
	// Filter components based on version support
	let supportedApiComponents = $derived(allApiComponents.filter(component => 
		!component.requiredFeature || isFeatureSupported($schemaStore.openApiVersion, component.requiredFeature as any)
	));
	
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
			{#each supportedApiComponents as component}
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
	
	<!-- Version-specific warnings -->
	{#if $schemaStore.openApiVersion === '2.0'}
		<div class="p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-lg">
			<div class="flex items-center gap-2 mb-1">
				<AlertTriangle class="w-4 h-4 text-yellow-600" />
				<span class="text-xs font-medium text-yellow-600">Swagger 2.0 Limitations</span>
			</div>
			<p class="text-xs text-yellow-600">Some modern OpenAPI features like callbacks, links, and webhooks are not available in Swagger 2.0.</p>
		</div>
	{/if}
	
	<!-- Security schemes info -->
	<div class="p-3 bg-blue-500/10 border border-blue-500/20 rounded-lg">
		<div class="flex items-center gap-2 mb-1">
			<Shield class="w-4 h-4 text-blue-600" />
			<span class="text-xs font-medium text-blue-600">Supported Security</span>
		</div>
		<div class="flex flex-wrap gap-1 mt-2">
			{#each versionConfig.securitySchemes as scheme}
				<Badge variant="outline" class="text-xs">{scheme}</Badge>
			{/each}
		</div>
	</div>
</div>
