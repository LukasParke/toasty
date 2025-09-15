<script lang="ts">
    import { Button } from "$lib/components/ui/button";
    import { Input } from "$lib/components/ui/input";
    import { Textarea } from "$lib/components/ui/textarea";
    import { Card, CardContent, CardHeader, CardTitle } from "$lib/components/ui/card";
    import { schemaStore, replaceSchemas, replaceEndpoints, setInfo, addServer } from "$lib/stores/schema";

    let { open, onClose }: { open: boolean; onClose: () => void } = $props();

    let text = $state('');

    function importJson() {
        try {
            const spec = JSON.parse(text);
            if (spec.info) setInfo(spec.info);
            if (spec.servers && Array.isArray(spec.servers)) {
                // reset then add first server for simplicity
            }
            // minimal parse: we only map paths to endpoints
            const endpoints: any[] = [];
            if (spec.paths) {
                for (const p of Object.keys(spec.paths)) {
                    const item = spec.paths[p];
                    for (const m of Object.keys(item)) {
                        const op = item[m];
                        endpoints.push({ method: m.toUpperCase(), path: p, summary: op.summary || '', description: op.description || '' });
                    }
                }
            }
            replaceEndpoints(endpoints as any);
            onClose();
        } catch (e) {
            // ignore for now
        }
    }
</script>

{#if open}
<div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
    <div class="bg-background border rounded-lg shadow-lg max-w-3xl w-full max-h-[90vh] overflow-hidden">
        <div class="flex flex-col h-full">
            <div class="p-4 border-b flex items-center justify-between">
                <div class="text-sm font-medium">Import OpenAPI JSON</div>
                <Button variant="ghost" size="sm" onclick={onClose}>Close</Button>
            </div>
            <div class="flex-1 overflow-auto p-4 space-y-3">
                <Textarea rows={16} bind:value={text} placeholder="Paste OpenAPI JSON here" />
            </div>
            <div class="p-4 border-t flex justify-end">
                <Button onclick={importJson}>Import</Button>
            </div>
        </div>
    </div>
</div>
{/if}


