<script lang="ts">
    import { Button } from "$lib/components/ui/button";
    import { Input } from "$lib/components/ui/input";
    import { Card, CardContent, CardHeader, CardTitle } from "$lib/components/ui/card";
    import { schemaStore, addEndpoint } from "$lib/stores/schema";

    let method = $state<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'>('GET');
    let path = $state('/resource');
    let summary = $state('');

    function addPath() {
        addEndpoint({ method, path, summary, description: '' , x: 0, y: 0});
        path = '/resource';
        summary = '';
    }
</script>

<Card>
    <CardHeader class="pb-3">
        <CardTitle class="text-sm">Paths</CardTitle>
    </CardHeader>
    <CardContent class="space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-6 gap-2 items-center">
            <select class="border rounded p-2" bind:value={method}>
                <option>GET</option>
                <option>POST</option>
                <option>PUT</option>
                <option>PATCH</option>
                <option>DELETE</option>
            </select>
            <Input class="md:col-span-3" bind:value={path} />
            <Input class="md:col-span-2" bind:value={summary} placeholder="Summary" />
            <Button variant="outline" onclick={addPath}>Add</Button>
        </div>

        <div class="space-y-2">
            {#each $schemaStore.endpoints as e}
                <div class="flex items-center justify-between border rounded p-2">
                    <div class="text-sm font-medium"><span class="mr-2">{e.method}</span>{e.path}</div>
                    <div class="text-xs text-muted-foreground">{e.summary}</div>
                </div>
            {/each}
        </div>
    </CardContent>
    <style></style>
</Card>


