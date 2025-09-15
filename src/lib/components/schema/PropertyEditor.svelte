<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Textarea } from '$lib/components/ui/textarea';
	import { Switch } from '$lib/components/ui/switch';
	import { Badge } from '$lib/components/ui/badge';
	import { Separator } from '$lib/components/ui/separator';
	import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card';
	import { Settings, Plus, Trash2, AlertTriangle } from 'lucide-svelte';
	import { schemaStore, updateSchema, type SchemaItem, type APIEndpoint } from '$lib/stores/schema';
	import { getVersionConfig, getAvailableFormats, isFeatureSupported } from '$lib/utils/openapi-versions';
	
	let versionConfig = $derived(getVersionConfig($schemaStore.openApiVersion));
	let selectedItem = $derived($schemaStore.selectedItem);
	
	// Form state for editing properties
	let editingName = $state('');
	let editingDescription = $state('');
	let editingRequired = $state(false);
	let editingNullable = $state(false);
	let editingFormat = $state('');
	let editingMinLength = $state('');
	let editingMaxLength = $state('');
	let editingMinimum = $state('');
	let editingMaximum = $state('');
	let editingPattern = $state('');
	let editingEnumValues = $state<string[]>([]);
	let editingExample = $state('');
	
	// Update form when selection changes
	$effect(() => {
		if (selectedItem && 'type' in selectedItem) {
			const item = selectedItem as SchemaItem;
			editingName = item.name || '';
			editingDescription = item.description || '';
			editingRequired = item.required || false;
			editingNullable = item.properties?.nullable || false;
			editingFormat = item.format || '';
			editingMinLength = item.properties?.minLength?.toString() || '';
			editingMaxLength = item.properties?.maxLength?.toString() || '';
			editingMinimum = item.properties?.minimum?.toString() || '';
			editingMaximum = item.properties?.maximum?.toString() || '';
			editingPattern = item.properties?.pattern || '';
			editingEnumValues = item.properties?.enum || [];
			editingExample = item.properties?.example || '';
		}
	});
	
	function saveChanges() {
		if (!selectedItem || !('type' in selectedItem)) return;
		
		const updates: Partial<SchemaItem> = {
			name: editingName,
			description: editingDescription,
			required: editingRequired,
			format: editingFormat || undefined,
			properties: {
				...selectedItem.properties,
				nullable: versionConfig.features.nullable ? editingNullable : undefined,
				minLength: editingMinLength ? parseInt(editingMinLength) : undefined,
				maxLength: editingMaxLength ? parseInt(editingMaxLength) : undefined,
				minimum: editingMinimum ? parseFloat(editingMinimum) : undefined,
				maximum: editingMaximum ? parseFloat(editingMaximum) : undefined,
				pattern: editingPattern || undefined,
				enum: editingEnumValues.length > 0 ? editingEnumValues : undefined,
				example: editingExample || undefined
			}
		};
		
		updateSchema(selectedItem.id, updates);
	}
	
	function addEnumValue() {
		editingEnumValues = [...editingEnumValues, ''];
	}
	
	function removeEnumValue(index: number) {
		editingEnumValues = editingEnumValues.filter((_, i) => i !== index);
	}
	
	function updateEnumValue(index: number, value: string) {
		editingEnumValues[index] = value;
		editingEnumValues = [...editingEnumValues];
	}
	
	let availableFormats = $derived(
		selectedItem && 'type' in selectedItem 
			? getAvailableFormats($schemaStore.openApiVersion, selectedItem.type)
			: []
	);
</script>

<!-- Created comprehensive property editor for schema components -->
<div class="space-y-4">
	{#if selectedItem}
		{#if 'type' in selectedItem}
			<!-- Schema Item Editor -->
			<Card>
				<CardHeader class="pb-3">
					<CardTitle class="text-sm flex items-center gap-2">
						<Settings class="w-4 h-4" />
						Schema Properties
					</CardTitle>
				</CardHeader>
				<CardContent class="space-y-4">
					<!-- Basic Properties -->
					<div class="space-y-3">
						<div>
							<Label for="name">Name</Label>
							<Input 
								id="name"
								bind:value={editingName}
								placeholder="Property name"
								onblur={saveChanges}
							/>
						</div>
						
						<div>
							<Label for="description">Description</Label>
							<Textarea 
								id="description"
								bind:value={editingDescription}
								placeholder="Describe this property..."
								rows={2}
								onblur={saveChanges}
							/>
						</div>
						
						<div class="flex items-center justify-between">
							<Label for="required">Required</Label>
							<Switch 
								id="required"
								bind:checked={editingRequired}
								onchange={saveChanges}
							/>
						</div>
						
						{#if versionConfig.features.nullable}
							<div class="flex items-center justify-between">
								<Label for="nullable">Nullable</Label>
								<Switch 
									id="nullable"
									bind:checked={editingNullable}
									onchange={saveChanges}
								/>
							</div>
						{/if}
					</div>
					
					<!-- Format Selection -->
					{#if availableFormats.length > 0}
						<Separator />
						<div>
							<Label for="format">Format</Label>
							<select 
								id="format"
								class="w-full mt-1 p-2 rounded border bg-input text-foreground"
								bind:value={editingFormat}
								onchange={saveChanges}
							>
								<option value="">No format</option>
								{#each availableFormats as format}
									<option value={format}>{format}</option>
								{/each}
							</select>
						</div>
					{/if}
					
					<!-- Type-specific constraints -->
					{#if selectedItem.type === 'string'}
						<Separator />
						<div class="space-y-3">
							<h4 class="text-sm font-medium">String Constraints</h4>
							<div class="grid grid-cols-2 gap-2">
								<div>
									<Label for="minLength">Min Length</Label>
									<Input 
										id="minLength"
										type="number"
										bind:value={editingMinLength}
										placeholder="0"
										onblur={saveChanges}
									/>
								</div>
								<div>
									<Label for="maxLength">Max Length</Label>
									<Input 
										id="maxLength"
										type="number"
										bind:value={editingMaxLength}
										placeholder="100"
										onblur={saveChanges}
									/>
								</div>
							</div>
							<div>
								<Label for="pattern">Pattern (Regex)</Label>
								<Input 
									id="pattern"
									bind:value={editingPattern}
									placeholder="^[a-zA-Z0-9]+$"
									onblur={saveChanges}
								/>
							</div>
						</div>
					{/if}
					
					{#if selectedItem.type === 'number' || selectedItem.type === 'integer'}
						<Separator />
						<div class="space-y-3">
							<h4 class="text-sm font-medium">Numeric Constraints</h4>
							<div class="grid grid-cols-2 gap-2">
								<div>
									<Label for="minimum">Minimum</Label>
									<Input 
										id="minimum"
										type="number"
										bind:value={editingMinimum}
										placeholder="0"
										onblur={saveChanges}
									/>
								</div>
								<div>
									<Label for="maximum">Maximum</Label>
									<Input 
										id="maximum"
										type="number"
										bind:value={editingMaximum}
										placeholder="100"
										onblur={saveChanges}
									/>
								</div>
							</div>
						</div>
					{/if}
					
					{#if selectedItem.type === 'enum' || editingEnumValues.length > 0}
						<Separator />
						<div class="space-y-3">
							<div class="flex items-center justify-between">
								<h4 class="text-sm font-medium">Enum Values</h4>
								<Button size="sm" variant="outline" onclick={addEnumValue}>
									<Plus class="w-3 h-3 mr-1" />
									Add
								</Button>
							</div>
							{#each editingEnumValues as value, index}
								<div class="flex items-center gap-2">
									<Input 
										bind:value={editingEnumValues[index]}
										placeholder="enum value"
										oninput={(e) => updateEnumValue(index, e.target.value)}
										onblur={saveChanges}
									/>
									<Button 
										size="sm" 
										variant="ghost" 
										class="text-destructive"
										onclick={() => removeEnumValue(index)}
									>
										<Trash2 class="w-3 h-3" />
									</Button>
								</div>
							{/each}
						</div>
					{/if}
					
					<!-- Example -->
					{#if versionConfig.features.examples}
						<Separator />
						<div>
							<Label for="example">Example</Label>
							<Input 
								id="example"
								bind:value={editingExample}
								placeholder="Example value"
								onblur={saveChanges}
							/>
						</div>
					{/if}
				</CardContent>
			</Card>
			
		{:else if 'method' in selectedItem}
			<!-- API Endpoint Editor -->
			<Card>
				<CardHeader class="pb-3">
					<CardTitle class="text-sm flex items-center gap-2">
						<Settings class="w-4 h-4" />
						Endpoint Properties
					</CardTitle>
				</CardHeader>
				<CardContent class="space-y-4">
					<div>
						<Label for="endpoint-path">Path</Label>
						<Input 
							id="endpoint-path"
							value={selectedItem.path}
							placeholder="/api/resource"
						/>
					</div>
					
					<div>
						<Label for="endpoint-summary">Summary</Label>
						<Input 
							id="endpoint-summary"
							value={selectedItem.summary || ''}
							placeholder="Brief description"
						/>
					</div>
					
					<div>
						<Label for="endpoint-description">Description</Label>
						<Textarea 
							id="endpoint-description"
							value={selectedItem.description || ''}
							placeholder="Detailed description..."
							rows={3}
						/>
					</div>
					
					<div class="flex items-center gap-2">
						<Badge class="font-mono">{selectedItem.method}</Badge>
						<span class="text-sm text-muted-foreground">HTTP Method</span>
					</div>
				</CardContent>
			</Card>
		{/if}
		
		<!-- Advanced Features (version-dependent) -->
		{#if 'type' in selectedItem}
			<Card>
				<CardHeader class="pb-3">
					<CardTitle class="text-sm">Advanced Features</CardTitle>
				</CardHeader>
				<CardContent class="space-y-3">
					{#if versionConfig.features.oneOf}
						<Button size="sm" variant="outline" class="w-full justify-start">
							<Plus class="w-3 h-3 mr-2" />
							Add oneOf
						</Button>
					{/if}
					
					{#if versionConfig.features.anyOf}
						<Button size="sm" variant="outline" class="w-full justify-start">
							<Plus class="w-3 h-3 mr-2" />
							Add anyOf
						</Button>
					{/if}
					
					{#if versionConfig.features.allOf}
						<Button size="sm" variant="outline" class="w-full justify-start">
							<Plus class="w-3 h-3 mr-2" />
							Add allOf
						</Button>
					{/if}
					
					{#if !versionConfig.features.oneOf && !versionConfig.features.anyOf}
						<div class="p-2 bg-yellow-500/10 border border-yellow-500/20 rounded text-xs">
							<div class="flex items-center gap-1 mb-1">
								<AlertTriangle class="w-3 h-3 text-yellow-600" />
								<span class="font-medium text-yellow-600">Limited Features</span>
							</div>
							<p class="text-yellow-600">oneOf/anyOf not available in {versionConfig.displayName}</p>
						</div>
					{/if}
				</CardContent>
			</Card>
		{/if}
		
	{:else}
		<div class="text-center text-muted-foreground py-8">
			<Settings class="w-8 h-8 mx-auto mb-2 opacity-50" />
			<p class="text-sm">Select a component to edit its properties</p>
		</div>
	{/if}
</div>
