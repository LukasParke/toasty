import { describe, expect, it } from "vitest"
import { generateSpec } from "./generate"
import type { ContentState, SchemaValue } from "$lib/model/types"

function blank(): ContentState {
	return {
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
}

function schemasFor(state: ContentState): Record<string, Record<string, unknown>> {
	const components = generateSpec(state, "d").components as { schemas?: Record<string, Record<string, unknown>> }
	return components.schemas ?? {}
}

describe("final generator arms", () => {
	it("emits every constraint flavor", () => {
		const state = blank()
		state.components["c"] = {
			kind: "component",
			id: "c",
			documentId: "d",
			name: "Constrained",
			value: {
				kind: "string",
				description: "d",
				deprecated: true,
				readOnly: true,
				writeOnly: true,
				example: "e",
				default: "def",
				title: "t",
				constraints: { format: "uuid", minLength: 2, maxLength: 4, pattern: "^a" },
			},
		}
		const schema = schemasFor(state).Constrained
		expect(schema).toMatchObject({
			description: "d",
			deprecated: true,
			readOnly: true,
			writeOnly: true,
			example: "e",
			default: "def",
			title: "t",
			format: "uuid",
			minLength: 2,
			maxLength: 4,
			pattern: "^a",
		})
	})

	it("emits numeric exclusive bounds and multipleOf", () => {
		const state = blank()
		state.components["c"] = {
			kind: "component",
			id: "c",
			documentId: "d",
			name: "Num",
			value: {
				kind: "number",
				constraints: { exclusiveMinimum: 0, exclusiveMaximum: 10, multipleOf: 2 },
			},
		}
		expect(schemasFor(state).Num).toMatchObject({
			exclusiveMinimum: 0,
			exclusiveMaximum: 10,
			multipleOf: 2,
		})
	})

	it("emits array bounds, object maxProperties and not-schemas", () => {
		const state = blank()
		state.components["a"] = {
			kind: "component",
			id: "a",
			documentId: "d",
			name: "Arr",
			value: { kind: "array", items: { kind: "string" }, constraints: { minItems: 1, maxItems: 3, uniqueItems: true } },
		}
		state.components["o"] = {
			kind: "component",
			id: "o",
			documentId: "d",
			name: "Obj",
			value: { kind: "object", properties: [], constraints: { maxProperties: 9 } },
		}
		state.components["n"] = {
			kind: "component",
			id: "n",
			documentId: "d",
			name: "Not",
			value: { kind: "not", value: { kind: "string" } },
		}
		const schemas = schemasFor(state)
		expect(schemas.Arr).toMatchObject({ minItems: 1, maxItems: 3, uniqueItems: true })
		expect(schemas.Obj.maxProperties).toBe(9)
		expect(schemas.Not.not).toEqual({ type: "string" })
	})

	it("marks deprecated operations and describes paths", () => {
		const state = blank()
		state.paths["p"] = {
			kind: "path",
			id: "p",
			documentId: "d",
			path: "/x",
			description: "path desc",
			operationIds: { delete: "op" },
		}
		state.operations["op"] = {
			kind: "operation",
			id: "op",
			pathId: "p",
			method: "delete",
			tags: [],
			deprecated: true,
			description: "op desc",
			parameterIds: [],
			responses: [{ id: "r", status: "204", description: "gone", content: {} }],
		}
		const spec = generateSpec(state, "d")
		const item = (spec.paths as Record<string, Record<string, unknown>>)["/x"]
		expect(item.description).toBe("path desc")
		expect(item.delete).toMatchObject({ deprecated: true, description: "op desc" })
	})

	it("carries contact, license and terms into info", () => {
		const state = blank()
		state.documents.d.info.termsOfService = "https://tos"
		state.documents.d.info.contact = { name: "Luke", email: "luke@tld" }
		state.documents.d.info.license = { name: "MIT" }
		const info = generateSpec(state, "d").info as Record<string, unknown>
		expect(info.termsOfService).toBe("https://tos")
		expect(info.contact).toMatchObject({ name: "Luke" })
		expect(info.license).toMatchObject({ name: "MIT" })
	})

	it("throws for unknown document ids", () => {
		expect(() => generateSpec(blank(), "nope")).toThrow(/Unknown document/)
	})

	it("wraps scalar values into 3.0 oneOf with discriminator passthrough", () => {
		const state = blank()
		state.documents.d.openApiVersion = "3.0.3"
		state.components["c"] = {
			kind: "component",
			id: "c",
			documentId: "d",
			name: "Disc",
			value: {
				kind: "oneOf",
				options: [{ kind: "string" }, { kind: "number" }],
				discriminator: { propertyName: "type" },
			},
		}
		const schema = schemasFor(state).Disc
		expect(schema.oneOf).toEqual([{ type: "string" }, { type: "number" }])
		expect(schema.discriminator).toEqual({ propertyName: "type" })
	})
})
