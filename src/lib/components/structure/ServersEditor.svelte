<script lang="ts">
    import { Button } from "$lib/components/ui/button";
    import { Input } from "$lib/components/ui/input";
    import { Card, CardContent, CardHeader, CardTitle } from "$lib/components/ui/card";
    import { schemaStore, addServer, updateServer, removeServer } from "$lib/stores/schema";

    function add() {
        addServer({ url: "https://api.example.com/v1", description: "New server" });
    }

    function updateUrl(i: number, value: string) {
        const current = $schemaStore.servers[i];
        updateServer(i, { ...current, url: value });
    }

    function updateDesc(i: number, value: string) {
        const current = $schemaStore.servers[i];
        updateServer(i, { ...current, description: value });
    }
</script>

<Card>
    <CardHeader class="pb-3">
        <div class="flex items-center justify-between">
            <CardTitle class="text-sm">Servers</CardTitle>
            <Button size="sm" variant="outline" onclick={add}>Add</Button>
        </div>
    </CardHeader>
    <CardContent class="space-y-3">
        {#each $schemaStore.servers as server, i}
            <div class="grid grid-cols-1 gap-2 md:grid-cols-5 items-center">
                <Input class="md:col-span-3" value={server.url} oninput={(event) => updateUrl(i, (event.currentTarget as HTMLInputElement).value)} />
                <Input class="md:col-span-2" value={server.description || ''} oninput={(event) => updateDesc(i, (event.currentTarget as HTMLInputElement).value)} />
                <div class="flex gap-2">
                    <Button size="sm" variant="outline" class="text-destructive" onclick={() => removeServer(i)}>Remove</Button>
                </div>
            </div>
        {/each}
    </CardContent>
    <style></style>
</Card>


