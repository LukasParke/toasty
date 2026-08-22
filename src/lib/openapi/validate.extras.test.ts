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

const codes = (state: ContentState) => validateWorkspace(state).map((issue) => issue.code)

describe("validateWorkspace coverage of every check", () => {
	it("flags missing info title and version", () => {
		const state = blank()
		state.documents.d.info.title = "  "
		state.documents.d.info.version = ""
		expect(codes(state)).toContain("info-title-missing")
		expect(codes(state)).toContain("info-version-missing")
	})

	it("flags duplicate parameter identity within a document", () => {
		const state = blank()
		state.parameters["p1"] = { kind: "parameter", id: "p1", documentId: "d", name: "q", in: "query", required: false, value: { kind: "string" } }
		state.parameters["p2"] = { kind: "parameter", id: "p2", documentId: "d", name: "q", in: "query", required: false, value: { kind: "string" } }
		expect(codes(state)).toContain("duplicate-name")
	})

	it("warns when a declared path parameter is not in the template", () => {
		const state = blank()
		state.parameters["extra"] = { kind: "parameter", id: "extra", documentId: "d", name: "limit", in: "path", required: true, value: { kind: "number" } }
		state.paths["p"] = { kind: "path", id: "p", documentId: "d", path: "/plain", operationIds: {} }
		state.operations["o"] = {
			kind: "operation",
			id: "o",
			pathId: "p",
			method: "get",
			tags: [],
			parameterIds: ["extra"],
			responses: [{ id: "r1", status: "200", description: "ok", content: {} }],
		}
		state.paths["p"].operationIds = { get: "o" }
		expect(codes(state)).toContain("path-param-extra")
	})

	it("warns on operations without responses", () => {
		const state = blank()
		state.paths["p"] = { kind: "path", id: "p", documentId: "d", path: "/x", operationIds: { get: "o" } }
		state.operations["o"] = { kind: "operation", id: "o", pathId: "p", method: "get", tags: [], parameterIds: [], responses: [] }
		expect(codes(state)).toContain("no-responses")
	})

	it("warns on responses without descriptions", () => {
		const state = blank()
		state.paths["p"] = { kind: "path", id: "p", documentId: "d", path: "/x", operationIds: { get: "o" } }
		state.operations["o"] = {
			kind: "operation",
			id: "o",
			pathId: "p",
			method: "get",
			tags: [],
			parameterIds: [],
			responses: [{ id: "r", status: "200", content: {} }],
		}
		expect(codes(state)).toContain("response-description-missing")
	})

	it("flags security requirements pointing at undefined schemes", () => {
		const state = blank()
		state.documents.d.security = [{ ghost: [] }]
		expect(codes(state)).toContain("unknown-security-scheme")
	})

	it("rejects null types outside 3.1", () => {
		const state = blank()
		state.documents.d.openApiVersion = "3.0.3"
		state.components["c"] = { kind: "component", id: "c", documentId: "d", name: "Nullish", value: { kind: "null" } }
		expect(codes(state)).toContain("null-type-version")
	})

	it("rejects empty enums", () => {
		const state = blank()
		state.components["c"] = { kind: "component", id: "c", documentId: "d", name: "Empty", value: { kind: "enum", values: [] } }
		expect(codes(state)).toContain("empty-enum")
	})

	it("sorts errors before warnings", () => {
		const state = blank()
		state.documents.d.info.title = ""
		state.paths["p"] = { kind: "path", id: "p", documentId: "d", path: "/x", operationIds: { get: "o" } }
		state.operations["o"] = {
			kind: "operation",
			id: "o",
			pathId: "p",
			method: "get",
			tags: [],
			parameterIds: [],
			responses: [{ id: "r", status: "200", content: {} }],
		}
		const issues = validateWorkspace(state)
		expect(issues[0].severity).toBe("error")
		expect(issues[issues.length - 1].severity).toBe("warning")
	})
})
