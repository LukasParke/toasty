import { describe, expect, it } from "vitest"
import { generateSpec } from "./generate"
import type { ContentState } from "$lib/model/types"

function withComponent(value: import("$lib/model/types").SchemaValue): ContentState {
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
		components: { c: { kind: "component", id: "c", documentId: "d", name: "C", value } },
		parameters: {},
		paths: {},
		operations: {},
	}
}

function schemasFor(state: ContentState): Record<string, Record<string, unknown>> {
	const components = generateSpec(state, "d").components as { schemas?: Record<string, Record<string, unknown>> }
	return components.schemas ?? {}
}

describe("enum typing in generated output", () => {
	it("types numeric enums as number", () => {
		const schemas = schemasFor(withComponent({ kind: "enum", values: [1, 2, 3] }))
		expect(schemas.C.type).toBe("number")
	})

	it("types boolean enums as boolean", () => {
		const schemas = schemasFor(withComponent({ kind: "enum", values: [true, false] }))
		expect(schemas.C.type).toBe("boolean")
	})

	it("leaves mixed enums untyped", () => {
		const schemas = schemasFor(withComponent({ kind: "enum", values: ["a", 1] }))
		expect(schemas.C.type).toBeUndefined()
	})
})
