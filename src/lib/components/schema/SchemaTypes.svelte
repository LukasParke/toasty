<script lang="ts">
	import { Card } from '$lib/components/ui/card';
	import { Badge } from '$lib/components/ui/badge';
	import { 
		Braces, 
		List, 
		Type, 
		Hash, 
		ToggleLeft, 
		ListOrdered,
		Globe,
		Calendar,
		Mail,
		Link
	} from 'lucide-svelte';
	
	const schemaTypes = [
		{
			type: 'object',
			icon: Braces,
			label: 'Object',
			description: 'Complex type with properties',
			color: 'bg-blue-500/10 text-blue-600 border-blue-500/20'
		},
		{
			type: 'array',
			icon: List,
			label: 'Array',
			description: 'List of items',
			color: 'bg-green-500/10 text-green-600 border-green-500/20'
		},
		{
			type: 'string',
			icon: Type,
			label: 'String',
			description: 'Text value',
			color: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20'
		},
		{
			type: 'number',
			icon: Hash,
			label: 'Number',
			description: 'Numeric value',
			color: 'bg-purple-500/10 text-purple-600 border-purple-500/20'
		},
		{
			type: 'integer',
			icon: Hash,
			label: 'Integer',
			description: 'Whole number',
			color: 'bg-purple-500/10 text-purple-600 border-purple-500/20'
		},
		{
			type: 'boolean',
			icon: ToggleLeft,
			label: 'Boolean',
			description: 'True or false',
			color: 'bg-red-500/10 text-red-600 border-red-500/20'
		},
		{
			type: 'enum',
			icon: ListOrdered,
			label: 'Enum',
			description: 'Fixed set of values',
			color: 'bg-orange-500/10 text-orange-600 border-orange-500/20'
		}
	];
	
	const formatTypes = [
		{
			type: 'string',
			format: 'date',
			icon: Calendar,
			label: 'Date',
			description: 'Date format (YYYY-MM-DD)',
			color: 'bg-cyan-500/10 text-cyan-600 border-cyan-500/20'
		},
		{
			type: 'string',
			format: 'email',
			icon: Mail,
			label: 'Email',
			description: 'Email address format',
			color: 'bg-cyan-500/10 text-cyan-600 border-cyan-500/20'
		},
		{
			type: 'string',
			format: 'uri',
			icon: Link,
			label: 'URI',
			description: 'URI/URL format',
			color: 'bg-cyan-500/10 text-cyan-600 border-cyan-500/20'
		},
		{
			type: 'string',
			format: 'uuid',
			icon: Globe,
			label: 'UUID',
			description: 'UUID format',
			color: 'bg-cyan-500/10 text-cyan-600 border-cyan-500/20'
		}
	];
	
	function handleDragStart(event: DragEvent, schemaType: any) {
		if (event.dataTransfer) {
			event.dataTransfer.setData('schema-type', schemaType.type);
			if (schemaType.format) {
				event.dataTransfer.setData('schema-format', schemaType.format);
			}
			event.dataTransfer.effectAllowed = 'copy';
		}
	}
	
	function handleFormatDragStart(event: DragEvent, formatType: any) {
		if (event.dataTransfer) {
			event.dataTransfer.setData('schema-type', formatType.type);
			event.dataTransfer.setData('schema-format', formatType.format);
			event.dataTransfer.effectAllowed = 'copy';
		}
	}
</script>

<div class="space-y-4">
	<div>
		<h3 class="text-sm font-semibold text-foreground mb-3">Basic Types</h3>
		<div class="grid grid-cols-2 gap-2">
			{#each schemaTypes as schemaType}
				<Card 
					class="p-3 cursor-grab hover:bg-accent/50 transition-colors border-dashed"
					draggable="true"
					ondragstart={(e) => handleDragStart(e, schemaType)}
				>
					<div class="flex items-center gap-2 mb-1">
						<schemaType.icon class="w-4 h-4 text-muted-foreground" />
						<span class="text-xs font-medium">{schemaType.label}</span>
					</div>
					<p class="text-xs text-muted-foreground">{schemaType.description}</p>
					<Badge class="text-xs mt-1 {schemaType.color}">{schemaType.type}</Badge>
				</Card>
			{/each}
		</div>
	</div>
	
	<div>
		<h3 class="text-sm font-semibold text-foreground mb-3">Format Types</h3>
		<div class="grid grid-cols-2 gap-2">
			{#each formatTypes as formatType}
				<Card 
					class="p-3 cursor-grab hover:bg-accent/50 transition-colors border-dashed"
					draggable="true"
					ondragstart={(e) => handleFormatDragStart(e, formatType)}
				>
					<div class="flex items-center gap-2 mb-1">
						<formatType.icon class="w-4 h-4 text-muted-foreground" />
						<span class="text-xs font-medium">{formatType.label}</span>
					</div>
					<p class="text-xs text-muted-foreground">{formatType.description}</p>
					<Badge class="text-xs mt-1 {formatType.color}">{formatType.format}</Badge>
				</Card>
			{/each}
		</div>
	</div>
</div>
