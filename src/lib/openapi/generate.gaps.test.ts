import { describe, expect, it } from "vitest"
import { generateEntityFragment, generateSpec, serializeSpec } from "./generate"
import type { ContentState } from "$lib/model/types"

function v2(): ContentState {
	return {
		documents: {
			doc: {
				kind: "document",
				id: "doc",
				name: "legacy.json",
				openApiVersion: "2.0",
				info: { title: "Legacy", version: "0.1" },
				servers: [{ url: "https://host.tld/base" }],
				securitySchemes: { basic: { type: "http", scheme: "basic" } },
				security: [{ basic: [] }],
			},
		},
		components: {
			cmp: { kind: "component", id: "cmp", documentId: "doc", name: "Item", value: { kind: "string", title: "Item" } },
		},
		parameters: {
			prm: {
				kind: "parameter",
				id: "prm",
				documentId: "doc",
				name: "limit",
				in: "query",
				required: false,
				value: { kind: "number", integer: true, constraints: { format: "int32", minimum: 1 } },
			},
			arrPrm: {
				kind: "parameter",
				id: "arrPrm",
				documentId: "doc",
				name: "ids",
				in: "query",
				required: false,
				value: { kind: "array", items: { kind: "number", integer: true } },
			},
		},
		paths: {
			p: { kind: "path", id: "p", documentId: "doc", path: "/items", summary: "list", operationIds: { get: "op" } },
		},
		operations: {
			op: {
				kind: "operation",
				id: "op",
				pathId: "p",
				method: "get",
				tags: ["items"],
				summary: "List items",
				description: "All items",
				operationId: "listItems",
				parameterIds: ["prm", "arrPrm"],
				responses: [
					{ id: "r200", status: "200", description: "ok", content: { "application/json": { value: { kind: "ref", targetId: "cmp" } } } },
				],
			},
		},
	}
}

describe("swagger 2.0 export paths", () => {
	it("emits definitions, typed query parameters and array items", () => {
		const spec = generateSpec(v2(), "doc")
		expect(spec.swagger).toBe("2.0")

		const parameters = spec.parameters as Record<string, Record<string, unknown>>
		expect(parameters.limit).toMatchObject({ type: "integer", format: "int32", minimum: 1 })
		const ids = parameters.ids as { type: string; items: { type: string }; $ref?: string }
		expect(ids.type).toBe("array")
		expect(ids.items).toMatchObject({ type: "integer" })

		const get = ((spec.paths as Record<string, never>)["/items"] as never as {
			get: { parameters: { $ref?: string; in?: string; schema?: unknown }[] }
		}).get
		expect(get.parameters[0].$ref).toBe("#/parameters/limit")
	})

	it("exports securityDefinitions and top-level security", () => {
		const spec = generateSpec(v2(), "doc")
		expect(spec.securityDefinitions).toMatchObject({ basic: { scheme: "basic" } })
		expect(spec.security).toEqual([{ basic: [] }])
	})
})
