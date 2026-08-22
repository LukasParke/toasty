import { describe, expect, it } from "vitest"
import { validateWorkspace } from "./validate"
import type { ContentState } from "$lib/model/types"

function blank(version: "3.1.0" | "3.0.3" = "3.1.0"): ContentState {
	return {
		documents: {
			d: {
				kind: "document",
				id: "d",
				name: "a.yaml",
				openApiVersion: version,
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

describe("validator gap coverage", () => {
	it("distinguishes unresolved pointers from vanished targets", () => {
		const state = blank()
		state.components["c1"] = {
			kind: "component",
			id: "c1",
			documentId: "d",
			name: "External",
			value: { kind: "ref", targetId: "", unresolvedPointer: "./elsewhere.yaml#/components/schemas/X" },
		}
		state.components["c2"] = {
			kind: "component",
			id: "c2",
			documentId: "d",
			name: "Dangling",
			value: { kind: "ref", targetId: "vanished" },
		}
		const messages = validateWorkspace(state).map((issue) => issue.message)
		expect(messages.some((message) => message.includes("./elsewhere.yaml"))).toBe(true)
		expect(messages.some((message) => message.includes("no longer exists"))).toBe(true)
	})

	it("walks refs nested inside arrays and additionalProperties", () => {
		const state = blank()
		state.components["c"] = {
			kind: "component",
			id: "c",
			documentId: "d",
			name: "Nested",
			value: {
				kind: "object",
				properties: [
					{ id: "p1", name: "list", required: false, value: { kind: "array", items: { kind: "ref", targetId: "ghost" } } },
				],
				additionalProperties: { kind: "ref", targetId: "ghost2" },
			},
		}
		const messages = validateWorkspace(state).map((issue) => issue.message)
		expect(messages.filter((message) => message.includes("no longer exists")).length).toBeGreaterThanOrEqual(2)
	})
})
