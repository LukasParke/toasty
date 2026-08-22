import { describe, expect, it } from "vitest"
import { validateWorkspace } from "./validate"
import type { ContentState } from "$lib/model/types"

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

describe("validator negative branches (clean specs stay clean)", () => {
	it("accepts matching path parameters", () => {
		const state = blank()
		state.parameters["pid"] = {
			kind: "parameter",
			id: "pid",
			documentId: "d",
			name: "id",
			in: "path",
			required: true,
			value: { kind: "number" },
		}
		state.paths["p"] = { kind: "path", id: "p", documentId: "d", path: "/items/{id}", operationIds: { get: "o" } }
		state.operations["o"] = {
			kind: "operation",
			id: "o",
			pathId: "p",
			method: "get",
			tags: [],
			parameterIds: ["pid"],
			responses: [{ id: "r", status: "200", description: "ok", content: {} }],
		}
		const issues = validateWorkspace(state)
		expect(issues.filter((issue) => issue.code.startsWith("path-param"))).toHaveLength(0)
	})

	it("accepts populated enums and 3.1 nulls", () => {
		const state = blank()
		state.components["c"] = {
			kind: "component",
			id: "c",
			documentId: "d",
			name: "Mixed",
			value: { kind: "oneOf", options: [{ kind: "enum", values: ["a"] }, { kind: "null" }] },
		}
		expect(validateWorkspace(state)).toHaveLength(0)
	})

	it("accepts defined security schemes and descriptions", () => {
		const state = blank()
		state.documents.d.securitySchemes = { key: { type: "http", scheme: "bearer" } }
		state.documents.d.security = [{ key: [] }]
		state.paths["p"] = { kind: "path", id: "p", documentId: "d", path: "/x", operationIds: { get: "o" } }
		state.operations["o"] = {
			kind: "operation",
			id: "o",
			pathId: "p",
			method: "get",
			tags: [],
			parameterIds: [],
			responses: [{ id: "r", status: "200", description: "ok", content: {} }],
		}
		expect(validateWorkspace(state)).toHaveLength(0)
	})
})
