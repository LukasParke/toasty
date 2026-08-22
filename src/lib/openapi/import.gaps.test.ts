import { describe, expect, it } from "vitest"
import { importSpecDocument, jsonToSchemaValue } from "./import"
import type { ContentState } from "$lib/model/types"

const EMPTY: ContentState = { documents: {}, components: {}, paths: {}, operations: {}, parameters: {} }

describe("importer gap coverage", () => {
	it("decodes escaped pointers and carries ref siblings", () => {
		const result = importSpecDocument(EMPTY, "api.yaml", {
			openapi: "3.1.0",
			info: { title: "T", version: "1" },
			components: { schemas: { "A/B": { type: "string" } } },
			paths: {},
		})
		const component = Object.values(result.content.components)[0]
		expect(component.name).toBe("A/B")

		const warnings: string[] = []
		const pointer = jsonToSchemaValue(
			{ $ref: "#/components/schemas/A~1B", description: "sibling desc" },
			{ schemaIds: {}, parameterIds: {}, warnings, fileName: "t" },
		)
		expect(pointer).toMatchObject({ kind: "ref", description: "sibling desc" })
	})

	it("maps multi-type arrays without null into anyOf", () => {
		const warnings: string[] = []
		const value = jsonToSchemaValue(
			{ type: ["string", "number"] },
			{ schemaIds: {}, parameterIds: {}, warnings, fileName: "t" },
		)
		expect(value.kind).toBe("anyOf")
		if (value.kind !== "anyOf") throw new Error("unreachable")
		expect(value.options.map((option) => option.kind)).toEqual(["string", "number"])
	})

	it("keeps not-schemas and object constraints", () => {
		const warnings: string[] = []
		const value = jsonToSchemaValue(
			{ not: { type: "string" }, minProperties: 2, maxProperties: 5 },
			{ schemaIds: {}, parameterIds: {}, warnings, fileName: "t" },
		)
		expect(value.kind).toBe("not")
		if (value.kind !== "not") throw new Error("unreachable")
		expect(value.value.kind).toBe("string")
	})

	it("imports additionalProperties as boolean and schema", () => {
		const warnings: string[] = []
		const boolCase = jsonToSchemaValue(
			{ type: "object", additionalProperties: false },
			{ schemaIds: {}, parameterIds: {}, warnings, fileName: "t" },
		)
		expect(boolCase).toMatchObject({ kind: "object", additionalProperties: false })

		const schemaCase = jsonToSchemaValue(
			{ type: "object", additionalProperties: { type: "number" } },
			{ schemaIds: {}, parameterIds: {}, warnings, fileName: "t" },
		)
		expect(schemaCase.kind).toBe("object")
		if (schemaCase.kind !== "object") throw new Error("unreachable")
		expect(schemaCase.additionalProperties).toMatchObject({ kind: "number" })
	})
})
