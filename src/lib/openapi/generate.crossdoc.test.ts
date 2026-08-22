import { describe, expect, it } from "vitest"
import { generateSpec } from "./generate"
import { validateWorkspace } from "./validate"
import type { ContentState } from "$lib/model/types"

function twoDocs(): ContentState {
	return {
		documents: {
			main: {
				kind: "document",
				id: "main",
				name: "openapi.yaml",
				openApiVersion: "3.1.0",
				info: { title: "Main", version: "1" },
				servers: [],
				securitySchemes: {},
				security: [],
			},
			shared: {
				kind: "document",
				id: "shared",
				name: "shared/common.yaml",
				openApiVersion: "3.1.0",
				info: { title: "Shared", version: "1" },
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

describe("cross-document parameter references", () => {
	it("points shared parameter refs at the relative file", () => {
		const state = twoDocs()
		state.parameters["sharedParam"] = {
			kind: "parameter",
			id: "sharedParam",
			documentId: "shared",
			name: "traceId",
			in: "header",
			required: false,
			value: { kind: "string" },
		}
		state.paths["p"] = { kind: "path", id: "p", documentId: "main", path: "/x", operationIds: { get: "op" } }
		state.operations["op"] = {
			kind: "operation",
			id: "op",
			pathId: "p",
			method: "get",
			tags: [],
			parameterIds: ["sharedParam"],
			responses: [{ id: "r", status: "200", description: "ok", content: {} }],
		}
		const spec = generateSpec(state, "main")
		const pathItem = (spec.paths as Record<string, Record<string, { parameters?: { $ref: string }[] }>>)["/x"]
		const get = pathItem.get
		expect(get.parameters?.[0].$ref).toBe("./shared/common.yaml#/components/parameters/traceId")
	})
})

describe("boolean and null schema exports", () => {
	it("exports booleans and 3.1 nulls with their types", () => {
		const state = twoDocs()
		state.components["flag"] = {
			kind: "component",
			id: "flag",
			documentId: "main",
			name: "Flag",
			value: { kind: "boolean" },
		}
		state.components["nothing"] = {
			kind: "component",
			id: "nothing",
			documentId: "main",
			name: "Nothing",
			value: { kind: "null" },
		}
		const schemas = (generateSpec(state, "main").components as { schemas: Record<string, { type?: string }> }).schemas
		expect(schemas.Flag.type).toBe("boolean")
		expect(schemas.Nothing.type).toBe("null")
	})
})

describe("validator scoping", () => {
	it("skips dangling operation ids without throwing", () => {
		const state = twoDocs()
		state.paths["p"] = {
			kind: "path",
			id: "p",
			documentId: "main",
			path: "/dangling",
			operationIds: { get: "ghost-op" },
		}
		expect(() => validateWorkspace(state)).not.toThrow()
	})

	it("reports per-document issues with the owning file name", () => {
		const state = twoDocs()
		state.components["otherDocComponent"] = {
			kind: "component",
			id: "otherDocComponent",
			documentId: "shared",
			name: "",
			value: { kind: "enum", values: [] },
		}
		state.components["mainDocComponent"] = {
			kind: "component",
			id: "mainDocComponent",
			documentId: "main",
			name: "",
			value: { kind: "enum", values: [] },
		}
		const emptyEnumIssues = validateWorkspace(state).filter((issue) => issue.code === "empty-enum")
		expect(emptyEnumIssues).toHaveLength(2)
		expect(emptyEnumIssues.map((issue) => issue.message)).toEqual(
			expect.arrayContaining([
				expect.stringContaining("shared/common.yaml"),
				expect.stringContaining("openapi.yaml"),
			]),
		)
	})
})
