import { describe, expect, it } from "vitest"
import { generateEntityFragment, generateSpec, specFileName } from "./generate"
import type { ContentState, SchemaValue } from "$lib/model/types"

function seeded(mutate: (state: ContentState) => void): ContentState {
	const state: ContentState = {
		documents: {
			d: {
				kind: "document",
				id: "d",
				name: "a.yaml",
				openApiVersion: "3.1.0",
				info: { title: "A", version: "1" },
				servers: [],
				securitySchemes: {},
				security: [],
			},
		},
		components: {},
		parameters: {},
		paths: {},
		operations: {},
	}
	mutate(state)
	return state
}

describe("generator gap coverage", () => {
	it("emits UNKNOWN refs for operations pointing at deleted parameters", () => {
		const state = seeded((s) => {
			s.operations["op"] = {
				kind: "operation",
				id: "op",
				pathId: "p",
				method: "get",
				tags: [],
				parameterIds: ["ghost"],
				responses: [],
			}
			s.paths["p"] = { kind: "path", id: "p", documentId: "d", path: "/x", operationIds: { get: "op" } }
		})
		const get = ((generateSpec(state, "d").paths as Record<string, never>)["/x"] as never as {
			get: { parameters: { $ref: string }[] }
		}).get
		expect(get.parameters[0].$ref).toBe("#/components/parameters/UNKNOWN")
	})

	it("emits not-schemas and boolean additionalProperties", () => {
		const state = seeded((s) => {
			s.components["c"] = {
				kind: "component",
				id: "c",
				documentId: "d",
				name: "Weird",
				value: {
					kind: "object",
					properties: [],
					additionalProperties: true,
					constraints: { minProperties: 1 },
				},
			}
			s.components["n"] = {
				kind: "component",
				id: "n",
				documentId: "d",
				name: "NotString",
				value: { kind: "not", value: { kind: "string" } },
			}
		})
		const schemas = (generateSpec(state, "d").components as { schemas: Record<string, Record<string, unknown>> }).schemas
		expect(schemas.Weird.additionalProperties).toBe(true)
		expect(schemas.Weird.minProperties).toBe(1)
		expect(schemas.NotString.not).toEqual({ type: "string" })
	})

	it("keeps 3.0 oneOf unions that have no null member", () => {
		const state = seeded((s) => {
			s.documents.d.openApiVersion = "3.0.3"
			s.components["c"] = {
				kind: "component",
				id: "c",
				documentId: "d",
				name: "Pair",
				value: { kind: "oneOf", options: [{ kind: "string" }, { kind: "number" }] },
			}
		})
		const schemas = (generateSpec(state, "d").components as { schemas: Record<string, Record<string, unknown>> }).schemas
		expect(schemas.Pair.oneOf).toEqual([{ type: "string" }, { type: "number" }])
	})

	it("parses invalid server URLs without crashing on 2.0", () => {
		const state = seeded((s) => {
			s.documents.d.openApiVersion = "2.0"
			s.documents.d.servers = [{ url: "not-a-url" }]
		})
		const spec = generateSpec(state, "d")
		expect(spec.host).toBeUndefined()
	})

	it("fragments tolerate documents and paths that vanished", () => {
		const state = seeded((s) => {
			s.operations["orphan"] = {
				kind: "operation",
				id: "orphan",
				pathId: "ghost-path",
				method: "get",
				tags: [],
				parameterIds: [],
				responses: [],
			}
		})
		const fragment = generateEntityFragment(state, "orphan") as { responses: Record<string, never> }
		expect(fragment.responses).toEqual({})
	})

	it("specFileName handles yml and nested names", () => {
		expect(specFileName("a/b/c.yml", "json")).toBe("a/b/c.json")
		expect(specFileName("plain", "yaml")).toBe("plain.yaml")
	})
})
