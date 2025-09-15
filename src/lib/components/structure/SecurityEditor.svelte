<script lang="ts">
    import { Button } from "$lib/components/ui/button";
    import { Input } from "$lib/components/ui/input";
    import { Card, CardContent, CardHeader, CardTitle } from "$lib/components/ui/card";
    import { schemaStore, addSecurityScheme, updateSecurityScheme, removeSecurityScheme, setSecurity } from "$lib/stores/schema";

    let newKey = $state('auth');
    let type = $state<'http' | 'apiKey' | 'oauth2'>('http');
    let scheme = $state<'bearer' | 'basic'>('bearer');
    let apiKeyName = $state('X-API-Key');
    let apiKeyIn = $state<'query' | 'header' | 'cookie'>('header');

    function addScheme() {
        if (type === 'http') {
            addSecurityScheme(newKey, { type: 'http', scheme });
        } else if (type === 'apiKey') {
            addSecurityScheme(newKey, { type: 'apiKey', name: apiKeyName, in: apiKeyIn });
        } else {
            addSecurityScheme(newKey, { type: 'oauth2', flows: {} });
        }
    }

    function toggleGlobal(key: string) {
        const current = $schemaStore.security;
        const exists = current.find((r) => key in r);
        if (exists) {
            setSecurity(current.filter((r) => !(key in r)));
        } else {
            setSecurity([...current, { [key]: [] }]);
        }
    }
</script>

<div class="space-y-4">
    <Card>
        <CardHeader class="pb-3">
            <CardTitle class="text-sm">Security Schemes</CardTitle>
        </CardHeader>
        <CardContent class="space-y-3">
            <div class="grid grid-cols-1 gap-2 md:grid-cols-5 items-center">
                <Input placeholder="scheme key" bind:value={newKey} />
                <select class="border rounded p-2" bind:value={type}>
                    <option value="http">HTTP</option>
                    <option value="apiKey">API Key</option>
                    <option value="oauth2">OAuth2</option>
                </select>
                {#if type === 'http'}
                    <select class="border rounded p-2" bind:value={scheme}>
                        <option value="bearer">bearer</option>
                        <option value="basic">basic</option>
                    </select>
                {:else if type === 'apiKey'}
                    <Input placeholder="name" bind:value={apiKeyName} />
                    <select class="border rounded p-2" bind:value={apiKeyIn}>
                        <option value="header">header</option>
                        <option value="query">query</option>
                        <option value="cookie">cookie</option>
                    </select>
                {/if}
                <Button variant="outline" onclick={addScheme}>Add</Button>
            </div>

            {#each Object.entries($schemaStore.securitySchemes) as [key, value]}
                <div class="flex items-center justify-between border rounded p-2">
                    <div class="text-sm font-medium">{key}</div>
                    <div class="flex items-center gap-2">
                        <Button size="sm" variant="outline" onclick={() => removeSecurityScheme(key)}>Remove</Button>
                        <Button size="sm" variant="outline" class={($schemaStore.security.find((r)=>key in r) ? 'bg-primary/10' : '')} onclick={() => toggleGlobal(key)}>Global</Button>
                    </div>
                </div>
            {/each}
        </CardContent>
    </Card>
</div>


