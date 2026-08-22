import { describe, expect, it } from "vitest"
import { importSpecDocument } from "./import"

const EMPTY = { documents: {}, components: {}, paths: {}, operations: {}, parameters: {} }

describe("final importer arms", () => {
	it("rejects non-object roots with a clear error", () => {
		expect(() => importSpecDocument(EMPTY, "x.yaml", 42)).toThrow(/Unrecognized specification/)
		expect(() => importSpecDocument(EMPTY, "x.yaml", null)).toThrow(/Unrecognized specification/)
	})

	it("imports quoted keys and escaped pointer tokens", () => {
		const result = importSpecDocument(EMPTY, "q.yaml", {
			openapi: "3.1.0",
			info: { title: "Q", version: "1" },
			components: { schemas: { "a~0b": { type: "string" } } },
			paths: {},
		})
		const names = Object.values(result.content.components).map((component) => component.name)
		expect(names).toEqual(["a~0b"])
	})

	it("imports requestBody without description and multiple content types", () => {
		const result = importSpecDocument(EMPTY, "m.yaml", {
			openapi: "3.1.0",
			info: { title: "M", version: "1" },
			paths: {
				"/m": {
					post: {
						requestBody: {
							required: true,
							content: {
								"application/json": { schema: { type: "object" } },
								"text/plain": { schema: { type: "string" } },
							},
						},
						responses: {},
					},
				},
			},
		})
		const operation = Object.values(result.content.operations)[0]
		const body = operation.requestBody
		if (!body) throw new Error("expected requestBody")
		expect(body.required).toBe(true)
		expect(Object.keys(body.content).sort()).toEqual(["application/json", "text/plain"])
	})

	it("imports nullable unions nested in arrays", () => {
		const result = importSpecDocument(EMPTY, "n.yaml", {
			openapi: "3.0.3",
			info: { title: "N", version: "1" },
			components: {
				schemas: {
					Maybe: { type: "array", nullable: true, items: { type: "string" } },
				},
			},
		})
		const component = Object.values(result.content.components)[0]
		if (component.value.kind !== "oneOf") throw new Error(`expected oneOf, got ${component.value.kind}`)
		expect(component.value.options.map((option) => option.kind)).toEqual(["array", "null"])
	})
})
