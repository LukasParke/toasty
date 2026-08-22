import { describe, expect, it } from "vitest"
import { importSpecDocument } from "./import"

const EMPTY = { documents: {}, components: {}, paths: {}, operations: {}, parameters: {} }

describe("importer defaults", () => {
	it("names anonymous inline parameters 'param'", () => {
		const result = importSpecDocument(EMPTY, "a.yaml", {
			openapi: "3.1.0",
			info: { title: "T", version: "1" },
			paths: {
				"/x": {
					get: {
						parameters: [{ in: "query", schema: { type: "string" } }],
						responses: { "200": { description: "ok" } },
					},
				},
			},
		})
		const operation = Object.values(result.content.operations)[0]
		const parameter = result.content.parameters[operation.parameterIds[0]]
		expect(parameter.name).toBe("param")
	})

	it("sorts response status keys deterministically", () => {
		const result = importSpecDocument(EMPTY, "a.yaml", {
			openapi: "3.1.0",
			info: { title: "T", version: "1" },
			paths: {
				"/x": {
					get: {
						responses: {
							default: { description: "d" },
							"9": { description: "weird" },
							"200": { description: "ok" },
						},
					},
				},
			},
		})
		const operation = Object.values(result.content.operations)[0]
		expect(operation.responses.map((response) => response.status)).toEqual(["200", "9", "default"])
	})

	it("imports documents without servers or description", () => {
		const result = importSpecDocument(EMPTY, "bare.json", {
			openapi: "3.1.0",
			info: { title: "Bare", version: "2" },
		})
		expect(result.content.documents[result.documentId].servers).toEqual([])
		expect(result.content.documents[result.documentId].info.description).toBeUndefined()
	})
})
