import { describe, expect, it } from "vitest"
import { importSpecDocument, jsonToSchemaValue } from "./import"
import { generateSpec } from "./generate"
import type { ContentState } from "$lib/model/types"

const ctx = () => ({ schemaIds: {}, parameterIds: {}, warnings: [], fileName: "g" })

describe("jsonToSchemaValue exhaustive arms", () => {
	it("handles every scalar primitive", () => {
		expect(jsonToSchemaValue(undefined, ctx())).toMatchObject({ kind: "object" })
		expect(jsonToSchemaValue(true, ctx())).toMatchObject({ kind: "object" })
		expect(jsonToSchemaValue(false, ctx()).kind).toBe("not")
		expect(jsonToSchemaValue("plain", ctx())).toMatchObject({ kind: "string" })
	})

	it("maps boolean enums and numeric formats", () => {
		const boolEnum = jsonToSchemaValue({ type: "boolean", enum: [true] }, ctx())
		expect(boolEnum).toMatchObject({ kind: "enum", values: [true] })

		const num = jsonToSchemaValue({ type: "number", format: "double", maximum: 9 }, ctx())
		expect(num).toMatchObject({ kind: "number", constraints: { format: "double", maximum: 9 } })
	})

	it("maps string patterns and array uniqueItems", () => {
		const str = jsonToSchemaValue({ type: "string", pattern: "^x", maxLength: 3 }, ctx())
		expect(str).toMatchObject({ constraints: { pattern: "^x", maxLength: 3 } })

		const arr = jsonToSchemaValue(
			{ type: "array", minItems: 1, maxItems: 2, uniqueItems: true, items: { type: "boolean" } },
			ctx(),
		)
		expect(arr).toMatchObject({ kind: "array" })
		if (arr.kind !== "array") throw new Error("unreachable")
		expect(arr.items).toMatchObject({ kind: "boolean" })
		expect(arr.constraints).toMatchObject({ uniqueItems: true })
	})

	it("maps object minProperties and additionalProperties schema", () => {
		const value = jsonToSchemaValue(
			{ type: "object", minProperties: 1, additionalProperties: { type: "string" } },
			ctx(),
		)
		expect(value.kind).toBe("object")
		if (value.kind !== "object") throw new Error("unreachable")
		expect(value.additionalProperties).toMatchObject({ kind: "string" })
		expect(value.constraints).toMatchObject({ minProperties: 1 })
	})
})

describe("importer full-document integration", () => {
	function EMPTY(): ContentState {
		return { documents: {}, components: {}, paths: {}, operations: {}, parameters: {} }
	}

	it("imports a rich document and re-generates it losslessly", () => {
		const source = {
			openapi: "3.1.0",
			info: { title: "Rich", version: "2" },
			servers: [{ url: "https://x.tld" }],
			paths: {
				"/things/{id}": {
					get: {
						tags: ["t"],
						parameters: [
							{ name: "id", in: "path", required: true, schema: { type: "string" } },
							{ name: "verbose", in: "query", schema: { type: "boolean" } },
						],
						responses: {
							"200": {
								description: "ok",
								content: { "application/json": { schema: { $ref: "#/components/schemas/Thing" } } },
							},
						},
					},
				},
			},
			components: {
				schemas: {
					Thing: { type: "object", required: ["id"], properties: { id: { type: "string" } } },
				},
			},
		}
		const result = importSpecDocument(EMPTY(), "rich.yaml", source)
		const regenerated = generateSpec(result.content, result.documentId)
		expect(regenerated.openapi).toBe("3.1.0")

		const paths = regenerated.paths as Record<
			string,
			Record<string, { parameters?: unknown[]; responses?: Record<string, unknown> }>
		>
		const get = paths["/things/{id}"].get
		expect(get.parameters?.length).toBe(2)
		expect(Object.keys(get.responses ?? {})).toEqual(["200"])

		const components = regenerated.components as { schemas: Record<string, unknown> }
		expect(Object.keys(components.schemas)).toEqual(["Thing"])
	})
})
