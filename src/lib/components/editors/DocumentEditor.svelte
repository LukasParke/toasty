<script lang="ts">
	import X from 'lucide-svelte/icons/x'
import Trash2 from 'lucide-svelte/icons/trash-2'
	import { ws } from "$lib/model/workspace.svelte"
	import { OPENAPI_VERSION_LIST } from "$lib/openapi/versions"
	import type { DocumentEntity, SecurityScheme, ServerEntry, SecurityRequirement } from "$lib/model/types"

	let { document }: { document: DocumentEntity } = $props()

	const inputCls = "h-8 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring"
	const sectionCls = "rounded-lg border border-border/60 p-3"
	const headingCls = "mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground"

	function setInfo(patch: Partial<DocumentEntity["info"]>, label: string) {
		ws.setInfo(document.id, patch)
		void label
	}

	function setServers(servers: ServerEntry[]) {
		ws.setDocumentField(document.id, "servers", servers, "Edit servers")
	}

	function setSchemes(securitySchemes: Record<string, SecurityScheme>) {
		ws.setDocumentField(document.id, "securitySchemes", securitySchemes, "Edit security schemes")
	}

	function setSecurity(security: SecurityRequirement[]) {
		ws.setDocumentField(document.id, "security", security, "Edit security requirements")
	}

	function addScheme() {
		let index = 1
		while (`scheme${index}` in document.securitySchemes) index += 1
		setSchemes({ ...document.securitySchemes, [`scheme${index}`]: { type: "http", scheme: "bearer" } })
	}

	const schemeKeys = $derived(Object.keys(document.securitySchemes))
</script>

<div class="space-y-4">
	<div class="grid grid-cols-[1fr_140px_170px] gap-2">
		<label class="block">
			<span class="mb-1 block text-xs font-medium text-muted-foreground">Title</span>
			<input class={`${inputCls} font-medium`} value={document.info.title} onchange={(e) => setInfo({ title: (e.currentTarget as HTMLInputElement).value.trim() || document.info.title }, "title")} />
		</label>
		<label class="block">
			<span class="mb-1 block text-xs font-medium text-muted-foreground">Version</span>
			<input class={inputCls} value={document.info.version} onchange={(e) => setInfo({ version: (e.currentTarget as HTMLInputElement).value.trim() || document.info.version }, "version")} />
		</label>
		<label class="block">
			<span class="mb-1 block text-xs font-medium text-muted-foreground">Spec version</span>
			<select
				class="h-8 w-full rounded-md border border-input bg-background px-1.5 text-sm"
				value={document.openApiVersion}
				onchange={(event) => ws.setDocumentField(document.id, "openApiVersion", (event.currentTarget as HTMLSelectElement).value as DocumentEntity["openApiVersion"], "Change spec version")}
			>
				{#each OPENAPI_VERSION_LIST as version (version)}
					<option value={version}>{version}</option>
				{/each}
			</select>
		</label>
	</div>

	<textarea
		class="h-16 w-full resize-y rounded-md border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus-visible:border-ring"
		placeholder="API description…"
		value={document.info.description ?? ""}
		onchange={(e) => setInfo({ description: (e.currentTarget as HTMLTextAreaElement).value.trim() || undefined }, "description")}
	/>

	<!-- servers -->
	<section class={sectionCls}>
		<h3 class={headingCls}>Servers</h3>
		<div class="space-y-1.5">
			{#each document.servers as server, index (index)}
				<div class="flex items-center gap-2">
					<input class={`${inputCls} h-7 flex-1 font-mono text-xs`} placeholder="https://api.example.com/v1" value={server.url} onchange={(e) => { const url = (e.currentTarget as HTMLInputElement).value.trim(); setServers(document.servers.map((entry, i) => (i === index ? { ...entry, url } : entry)).filter((entry) => entry.url !== "")) }} />
					<input class={`${inputCls} h-7 max-w-40 text-xs`} placeholder="description…" value={server.description ?? ""} onchange={(e) => { const description = (e.currentTarget as HTMLInputElement).value.trim(); setServers(document.servers.map((entry, i) => (i === index ? { ...entry, ...(description ? { description } : {}) } : entry))) }} />
					<button type="button" class="rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground" onclick={() => setServers(document.servers.filter((_, i) => i !== index))}><X class="h-3 w-3" aria-hidden="true" /></button>
				</div>
			{/each}
			<button type="button" class="text-xs text-primary hover:underline" onclick={() => setServers([...document.servers, { url: "" }])}>+ server</button>
		</div>
	</section>

	<!-- security schemes -->
	<section class={sectionCls}>
		<h3 class={headingCls}>Security schemes</h3>
		<div class="space-y-2">
			{#each schemeKeys as key (key)}
				{@const scheme = document.securitySchemes[key]}
				<div class="rounded border border-border/50 p-2">
					<div class="flex items-center gap-2">
						<input class={`${inputCls} h-7 max-w-40 font-mono text-xs`} value={key} onchange={(e) => { const nextKey = (e.currentTarget as HTMLInputElement).value.trim(); if (!nextKey || nextKey === key) return; const entries = Object.entries(document.securitySchemes).map(([k, v]) => [k === key ? nextKey : k, v] as const); setSchemes(Object.fromEntries(entries)) }} />
						<select class="h-7 rounded border border-input bg-background px-1 text-xs" value={scheme.type} onchange={(e) => { const type = (e.currentTarget as HTMLSelectElement).value as SecurityScheme["type"]; const base: Record<string, unknown> = { type }; if (type === "http") base.scheme = "bearer"; if (type === "apiKey") Object.assign(base, { name: key, in: "header" }); if (type === "oauth2") base.flows = {}; if (type === "openIdConnect") base.openIdConnectUrl = ""; setSchemes({ ...document.securitySchemes, [key]: base as SecurityScheme }) }}>
							<option value="http">HTTP</option>
							<option value="apiKey">API key</option>
							<option value="oauth2">OAuth2</option>
							<option value="openIdConnect">OpenID Connect</option>
						</select>
						<button type="button" class="ml-auto rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground" onclick={() => { const next = { ...document.securitySchemes }; delete next[key]; setSchemes(next) }}><X class="h-3 w-3" aria-hidden="true" /></button>
					</div>
					<div class="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
						{#if scheme.type === "http"}
							<select class="h-6 rounded border border-input bg-background px-1 text-xs" value={scheme.scheme} onchange={(e) => setSchemes({ ...document.securitySchemes, [key]: { ...scheme, scheme: (e.currentTarget as HTMLSelectElement).value } })}>
								<option value="bearer">bearer</option>
								<option value="basic">basic</option>
								<option value="digest">digest</option>
							</select>
							{#if scheme.scheme === "bearer"}
								<input class="h-6 w-24 rounded border border-input bg-background px-1 text-xs" placeholder="JWT format" value={scheme.bearerFormat ?? ""} onchange={(e) => setSchemes({ ...document.securitySchemes, [key]: { ...scheme, bearerFormat: (e.currentTarget as HTMLInputElement).value.trim() || undefined } })} />
							{/if}
						{:else if scheme.type === "apiKey"}
							<input class="h-6 w-28 rounded border border-input bg-background px-1 text-xs" placeholder="name" value={scheme.name} onchange={(e) => setSchemes({ ...document.securitySchemes, [key]: { ...scheme, name: (e.currentTarget as HTMLInputElement).value.trim() || scheme.name } })} />
							<select class="h-6 rounded border border-input bg-background px-1 text-xs" value={scheme.in} onchange={(e) => setSchemes({ ...document.securitySchemes, [key]: { ...scheme, in: (e.currentTarget as HTMLSelectElement).value as "query" | "header" | "cookie" } })}>
								<option value="query">query</option>
								<option value="header">header</option>
								<option value="cookie">cookie</option>
							</select>
						{:else if scheme.type === "openIdConnect"}
							<input class="h-6 flex-1 rounded border border-input bg-background px-1 font-mono text-xs" placeholder="https://…/.well-known/openid-configuration" value={scheme.openIdConnectUrl} onchange={(e) => setSchemes({ ...document.securitySchemes, [key]: { ...scheme, openIdConnectUrl: (e.currentTarget as HTMLInputElement).value.trim() } })} />
						{:else if scheme.type === "oauth2"}
							<span class="text-muted-foreground">flows edited via export (v1)</span>
						{/if}
					</div>
				</div>
			{/each}
			<button type="button" class="text-xs text-primary hover:underline" onclick={addScheme}>+ scheme</button>
		</div>
	</section>

	<!-- global security requirements -->
	<section class={sectionCls}>
		<h3 class={headingCls}>Global security</h3>
		<div class="space-y-1.5">
			{#each document.security as requirement, index (index)}
				<div class="flex items-center gap-2">
					<select
						class="h-7 max-w-44 rounded border border-input bg-background px-1 font-mono text-xs"
						value={Object.keys(requirement)[0] ?? ""}
						onchange={(e) => { const schemeKey = (e.currentTarget as HTMLSelectElement).value; setSecurity(document.security.map((entry, i) => (i === index ? { [schemeKey]: [] } : entry))) }}
					>
						<option value="">—</option>
						{#each schemeKeys as key (key)}
							<option value={key}>{key}</option>
						{/each}
					</select>
					<input class={`${inputCls} h-7 flex-1 text-xs`} placeholder="scopes (comma separated)" value={Object.values(requirement)[0]?.join(", ") ?? ""} onchange={(e) => { const scopes = (e.currentTarget as HTMLInputElement).value.split(",").map((scope) => scope.trim()).filter(Boolean); const schemeKey = Object.keys(requirement)[0]; if (schemeKey) setSecurity(document.security.map((entry, i) => (i === index ? { [schemeKey]: scopes } : entry))) }} />
					<button type="button" class="rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground" onclick={() => setSecurity(document.security.filter((_, i) => i !== index))}><X class="h-3 w-3" aria-hidden="true" /></button>
				</div>
			{/each}
			{#if schemeKeys.length > 0}
				<button type="button" class="text-xs text-primary hover:underline" onclick={() => setSecurity([...document.security, { [schemeKeys[0]]: [] }])}>+ requirement</button>
			{/if}
		</div>
	</section>

	<button
		type="button"
		class="rounded-md border border-destructive/40 px-2 py-1 text-xs text-destructive hover:bg-destructive/10"
		onclick={() => confirm(`Delete "${document.name}" and all its entities?`) && ws.deleteDocument(document.id)}
	>
		<Trash2 class="h-3.5 w-3.5" aria-hidden="true" /> Delete document
	</button>
</div>
