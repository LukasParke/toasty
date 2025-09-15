<script lang="ts">
    import { Input } from "$lib/components/ui/input";
    import { Textarea } from "$lib/components/ui/textarea";
    import { Card, CardContent, CardHeader, CardTitle } from "$lib/components/ui/card";
    import { schemaStore, setInfo } from "$lib/stores/schema";

    let title = $state($schemaStore.info.title);
    let version = $state($schemaStore.info.version);
    let description = $state($schemaStore.info.description ?? "");

    function commit() {
        setInfo({ title, version, description });
    }
</script>

<Card>
    <CardHeader class="pb-3">
        <CardTitle class="text-sm">API Info</CardTitle>
    </CardHeader>
    <CardContent class="space-y-4">
        <div>
            <label class="text-sm font-medium" for="info-title">Title</label>
            <Input id="info-title" bind:value={title} onblur={commit} />
        </div>
        <div>
            <label class="text-sm font-medium" for="info-version">Version</label>
            <Input id="info-version" bind:value={version} onblur={commit} />
        </div>
        <div>
            <label class="text-sm font-medium" for="info-description">Description</label>
            <Textarea id="info-description" bind:value={description} rows={3} onblur={commit} />
        </div>
    </CardContent>
    <style></style>
</Card>


