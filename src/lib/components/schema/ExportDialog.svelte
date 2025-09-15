<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Textarea } from '$lib/components/ui/textarea';
	import { Badge } from '$lib/components/ui/badge';
	import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card';
	import { Separator } from '$lib/components/ui/separator';
	import { 
		Download, 
		FileText, 
		Copy, 
		CheckCircle, 
		AlertTriangle, 
		XCircle,
		Eye,
		Settings
	} from 'lucide-svelte';
	import { schemaStore } from '$lib/stores/schema';
	import { generateOpenAPISpec, validateOpenAPISpec, downloadOpenAPISpec, type OpenAPISpec } from '$lib/utils/openapi-generator';
	
	interface ExportDialogProps {
		open: boolean;
		onClose: () => void;
	}
	
	let { open, onClose }: ExportDialogProps = $props();
	
	let apiTitle = $state('My API');
	let apiVersion = $state('1.0.0');
	let apiDescription = $state('API specification generated with OpenAPI Designer');
	let serverUrl = $state('https://api.example.com/v1');
	let showPreview = $state(false);
	let copied = $state(false);
	
	let generatedSpec = $derived.by(() => {
		if (!open) return null;
		
		const spec = generateOpenAPISpec($schemaStore);
		spec.info.title = apiTitle;
		spec.info.version = apiVersion;
		spec.info.description = apiDescription;
		
		if (spec.servers && spec.servers.length > 0) {
			spec.servers[0].url = serverUrl;
		}
		
		return spec;
	});
	
	let validationIssues = $derived(generatedSpec ? validateOpenAPISpec(generatedSpec) : []);
	let hasErrors = $derived(validationIssues.some(issue => issue.type === 'error'));
	let hasWarnings = $derived(validationIssues.some(issue => issue.type === 'warning'));
	
	function handleExport() {
		if (generatedSpec && !hasErrors) {
			const filename = `${apiTitle.toLowerCase().replace(/\s+/g, '-')}-openapi.json`;
			downloadOpenAPISpec(generatedSpec, filename);
			onClose();
		}
	}
	
	function copyToClipboard() {
		if (generatedSpec) {
			navigator.clipboard.writeText(JSON.stringify(generatedSpec, null, 2));
			copied = true;
			setTimeout(() => copied = false, 2000);
		}
	}
	
	function togglePreview() {
		showPreview = !showPreview;
	}
</script>

{#if open}
	<!-- Created comprehensive export dialog with validation and preview -->
	<div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
		<div class="bg-background border rounded-lg shadow-lg max-w-4xl w-full max-h-[90vh] overflow-hidden">
			<div class="flex flex-col h-full">
				<!-- Header -->
				<div class="p-6 border-b">
					<div class="flex items-center justify-between">
						<div>
							<h2 class="text-xl font-semibold">Export OpenAPI Specification</h2>
							<p class="text-sm text-muted-foreground mt-1">Configure and download your API specification</p>
						</div>
						<Button variant="ghost" size="sm" onclick={onClose}>
							<XCircle class="w-4 h-4" />
						</Button>
					</div>
				</div>
				
				<!-- Content -->
				<div class="flex-1 overflow-auto">
					<div class="grid grid-cols-1 lg:grid-cols-2 gap-6 p-6">
						<!-- Configuration -->
						<div class="space-y-4">
							<Card>
								<CardHeader>
									<CardTitle class="text-sm flex items-center gap-2">
										<Settings class="w-4 h-4" />
										API Information
									</CardTitle>
								</CardHeader>
								<CardContent class="space-y-4">
									<div>
										<Label for="api-title">Title</Label>
										<Input 
											id="api-title"
											bind:value={apiTitle}
											placeholder="My API"
										/>
									</div>
									
									<div>
										<Label for="api-version">Version</Label>
										<Input 
											id="api-version"
											bind:value={apiVersion}
											placeholder="1.0.0"
										/>
									</div>
									
									<div>
										<Label for="api-description">Description</Label>
										<Textarea 
											id="api-description"
											bind:value={apiDescription}
											placeholder="Describe your API..."
											rows={3}
										/>
									</div>
									
									{#if $schemaStore.openApiVersion !== '2.0'}
										<div>
											<Label for="server-url">Server URL</Label>
											<Input 
												id="server-url"
												bind:value={serverUrl}
												placeholder="https://api.example.com/v1"
											/>
										</div>
									{/if}
								</CardContent>
							</Card>
							
							<!-- Validation Results -->
							<Card>
								<CardHeader>
									<CardTitle class="text-sm flex items-center gap-2">
										{#if hasErrors}
											<XCircle class="w-4 h-4 text-destructive" />
										{:else if hasWarnings}
											<AlertTriangle class="w-4 h-4 text-yellow-500" />
										{:else}
											<CheckCircle class="w-4 h-4 text-green-500" />
										{/if}
										Validation Results
									</CardTitle>
								</CardHeader>
								<CardContent>
									{#if validationIssues.length === 0}
										<div class="flex items-center gap-2 text-green-600">
											<CheckCircle class="w-4 h-4" />
											<span class="text-sm">No issues found</span>
										</div>
									{:else}
										<div class="space-y-2">
											{#each validationIssues as issue}
												<div class="flex items-start gap-2 text-sm">
													{#if issue.type === 'error'}
														<XCircle class="w-4 h-4 text-destructive mt-0.5 flex-shrink-0" />
													{:else}
														<AlertTriangle class="w-4 h-4 text-yellow-500 mt-0.5 flex-shrink-0" />
													{/if}
													<div>
														<div class="font-medium">{issue.message}</div>
														{#if issue.path}
															<div class="text-muted-foreground text-xs">{issue.path}</div>
														{/if}
													</div>
												</div>
											{/each}
										</div>
									{/if}
								</CardContent>
							</Card>
							
							<!-- Statistics -->
							<Card>
								<CardHeader>
									<CardTitle class="text-sm">Specification Summary</CardTitle>
								</CardHeader>
								<CardContent>
									<div class="grid grid-cols-2 gap-4 text-sm">
										<div>
											<div class="font-medium">Schemas</div>
											<div class="text-muted-foreground">{$schemaStore.schemas.length}</div>
										</div>
										<div>
											<div class="font-medium">Endpoints</div>
											<div class="text-muted-foreground">{$schemaStore.endpoints.length}</div>
										</div>
										<div>
											<div class="font-medium">Version</div>
											<div class="text-muted-foreground">{$schemaStore.openApiVersion}</div>
										</div>
										<div>
											<div class="font-medium">Format</div>
											<div class="text-muted-foreground">JSON</div>
										</div>
									</div>
								</CardContent>
							</Card>
						</div>
						
						<!-- Preview -->
						<div class="space-y-4">
							<div class="flex items-center justify-between">
								<h3 class="text-sm font-medium">Specification Preview</h3>
								<div class="flex gap-2">
									<Button size="sm" variant="outline" onclick={togglePreview}>
										<Eye class="w-3 h-3 mr-1" />
										{showPreview ? 'Hide' : 'Show'}
									</Button>
									<Button size="sm" variant="outline" onclick={copyToClipboard}>
										{#if copied}
											<CheckCircle class="w-3 h-3 mr-1" />
											Copied
										{:else}
											<Copy class="w-3 h-3 mr-1" />
											Copy
										{/if}
									</Button>
								</div>
							</div>
							
							{#if showPreview && generatedSpec}
								<div class="border rounded-lg bg-muted/20 p-4 max-h-96 overflow-auto">
									<pre class="text-xs text-foreground whitespace-pre-wrap">{JSON.stringify(generatedSpec, null, 2)}</pre>
								</div>
							{:else}
								<div class="border-2 border-dashed border-border rounded-lg p-8 text-center">
									<FileText class="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
									<p class="text-sm text-muted-foreground">Click "Show" to preview the generated specification</p>
								</div>
							{/if}
						</div>
					</div>
				</div>
				
				<!-- Footer -->
				<div class="p-6 border-t bg-muted/20">
					<div class="flex items-center justify-between">
						<div class="flex items-center gap-2">
							{#if hasErrors}
								<Badge variant="destructive">
									<XCircle class="w-3 h-3 mr-1" />
									{validationIssues.filter(i => i.type === 'error').length} errors
								</Badge>
							{/if}
							{#if hasWarnings}
								<Badge variant="secondary">
									<AlertTriangle class="w-3 h-3 mr-1" />
									{validationIssues.filter(i => i.type === 'warning').length} warnings
								</Badge>
							{/if}
							{#if !hasErrors && !hasWarnings}
								<Badge variant="secondary" class="text-green-600">
									<CheckCircle class="w-3 h-3 mr-1" />
									Ready to export
								</Badge>
							{/if}
						</div>
						
						<div class="flex gap-2">
							<Button variant="outline" onclick={onClose}>Cancel</Button>
							<Button onclick={handleExport} disabled={hasErrors}>
								<Download class="w-4 h-4 mr-2" />
								Export JSON
							</Button>
						</div>
					</div>
				</div>
			</div>
		</div>
	</div>
{/if}
