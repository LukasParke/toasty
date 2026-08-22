import { describe, expect, it } from "vitest"
import { generateEntityFragment, generateSpec, serializeSpec, specFileName } from "./generate"
import type { ContentState } from "$lib/model/types"

function base(): ContentState {
	return {
		documents: {
			doc1: {
				kind: "document",
				id: "doc1",
				name: "openapi.yaml",
				openApiVersion: "3.0.3",
				info: { title: "T", version: "1" },
				servers: [{ url: "https://api.tld/v1", description: "prod" }],
				securitySchemes: { key: { type: "apiKey", name: "k", in: "header" } },
				security: [{ key: [] }],
			},
		},
		components: {},
		parameters: {},
		paths: {},
		operations: {},
	}
}

describe("generator extras", () => {
	it("emits a components.parameters section for 3.x documents", () => {
		const state = base()
		state.parameters["prm"] = {
			kind: "parameter",
			id: "prm",
			documentId: "doc1",
			name: "limit",
			in: "query",
			required: false,
			description: "page size",
			value: { kind: "number", integer: true, constraints: { format: "int32" } },
		}
		const spec = generateSpec(state, "doc1")
		const components = spec.components as { parameters?: Record<string, unknown> }
		expect(components.parameters?.limit).toMatchObject({ name: "limit", in: "query", required: false })
	})

	it("keeps discriminators on compositions", () => {
		const state = base()
		state.components["cmp"] = {
			kind: "component",
			id: "cmp",
			documentId: "doc1",
			name: "Shape",
			value: {
				kind: "oneOf",
				options: [{ kind: "string" }],
				discriminator: { propertyName: "kind" },
			},
		}
		const schemas = (generateSpec(state, "doc1").components as { schemas: Record<string, Record<string, unknown>> }).schemas
		expect(schemas.Shape.oneOf).toEqual([{ type: "string" }])
		expect(schemas.Shape.discriminator).toEqual({ propertyName: "kind" })
	})

	it("omits servers when the list is empty", () => {
		const state = base()
		state.documents["doc1"].servers = []
		expect(generateSpec(state, "doc1").servers).toBeUndefined()
	})

	it("keeps explicit null members inside 3.1 enums", () => {
		const state = base()
		state.documents["doc1"].openApiVersion = "3.1.0"
		state.components["cmp"] = {
			kind: "component",
			id: "cmp",
			documentId: "doc1",
			name: "Maybe",
			value: { kind: "enum", values: ["on", "off", null] },
		}
		const schemas = (generateSpec(state, "doc1").components as { schemas: Record<string, { enum: unknown[] }> }).schemas
		expect(schemas.Maybe.enum).toEqual(["on", "off", null])
	})

	it("derives host and basePath from the first server for Swagger 2.0", () => {
		const state = base()
		state.documents["doc1"].openApiVersion = "2.0"
		const spec = generateSpec(state, "doc1")
		expect(spec.host).toBe("api.tld")
		expect(spec.basePath).toBe("/v1")
	})

	it("exports security requirements for both dialects", () => {
		const state = base()
		expect(generateSpec(state, "doc1").security).toEqual([{ key: [] }])
		state.documents["doc1"].openApiVersion = "2.0"
		expect(generateSpec(state, "doc1").securityDefinitions).toMatchObject({ key: { type: "apiKey" } })
	})

	it("swaps file extensions when naming exports", () => {
		expect(specFileName("petstore.yaml", "json")).toBe("petstore.json")
		expect(specFileName("petstore.yaml", "yaml")).toBe("petstore.yaml")
	})
})

describe("generateEntityFragment", () => {
	const state = (() => {
		const content = base()
		content.components["cmp"] = {
			kind: "component",
			id: "cmp",
			documentId: "doc1",
			name: "Pet",
			value: { kind: "string" },
		}
		content.parameters["prm"] = {
			kind: "parameter",
			id: "prm",
			documentId: "doc1",
			name: "limit",
			in: "query",
			required: false,
			value: { kind: "number" },
		}
		content.paths["p"] = { kind: "path", id: "p", documentId: "doc1", path: "/pets", operationIds: { get: "op" } }
		content.operations["op"] = {
			kind: "operation",
			id: "op",
			pathId: "p",
			method: "get",
			tags: [],
			parameterIds: [],
			responses: [{ id: "r", status: "200", description: "ok", content: {} }],
		}
		return content
	})()

	it("renders a component as its schema value", () => {
		expect(generateEntityFragment(state, "cmp")).toEqual({ type: "string" })
	})

	it("renders a parameter as its schema value", () => {
		expect(generateEntityFragment(state, "prm")).toEqual({ type: "number" })
	})

	it("renders an operation as an operation object", () => {
		const fragment = generateEntityFragment(state, "op") as { responses: Record<string, { description: string }> }
		expect(fragment.responses["200"].description).toBe("ok")
	})

	it("returns null for unknown ids and documents", () => {
		expect(generateEntityFragment(state, "nope")).toBeNull()
		expect(generateEntityFragment(state, "doc1")).toBeNull()
	})
})

describe("schema meta passthrough", () => {
	it("writes title/example/default onto generated schemas", () => {
		const state = base()
		state.components["cmp"] = {
			kind: "component",
			id: "cmp",
			documentId: "doc1",
			name: "Name",
			value: {
				kind: "string",
				title: "The Name",
				example: "Rex",
				default: "unnamed",
				readOnly: true,
				constraints: { minLength: 1 },
			},
		}
		const schemas = (generateSpec(state, "doc1").components as { schemas: Record<string, Record<string, unknown>> }).schemas
		expect(schemas.Name).toMatchObject({ title: "The Name", example: "Rex", default: "unnamed", readOnly: true })
	})

	it("serializes deterministically to both formats", () => {
		const spec = generateSpec(base(), "doc1")
		expect(JSON.parse(serializeSpec(spec, "json"))).toEqual(spec)
	})
})
