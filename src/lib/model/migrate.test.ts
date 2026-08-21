import { describe, expect, it } from "vitest"
import { migrateKind, kindTagOf, templateFor } from "./migrate"
import type { SchemaValue } from "./types"

describe("migrateKind", () => {
	const described: SchemaValue = {
		kind: "object",
		description: "A pet",
		deprecated: true,
		properties: [{ id: "p1", name: "name", required: true, value: { kind: "string" } }],
	}

	it("always carries shared meta across kind changes", () => {
		const next = migrateKind(described, "string")
		expect(next.kind).toBe("string")
		expect(next.description).toBe("A pet")
		expect(next.deprecated).toBe(true)
	})

	it("wraps an object into an array item shape without loss", () => {
		const next = migrateKind(described, "array")
		expect(next.kind).toBe("array")
		expect(next.description).toBe("A pet")
		if (next.kind !== "array") throw new Error("unreachable")
		expect(next.items).toMatchObject({ kind: "object", properties: described.properties })
	})

	it("unwraps array-of-object items back into an object", () => {
		const arrayValue: SchemaValue = { kind: "array", items: described }
		const next = migrateKind(arrayValue, "object")
		expect(next.kind).toBe("object")
		if (next.kind !== "object") throw new Error("unreachable")
		expect(next.properties).toEqual(described.properties)
	})

	it("rescues an enum's first value as an example when going to string", () => {
		const enumValue: SchemaValue = { kind: "enum", values: ["available", "sold"] }
		const next = migrateKind(enumValue, "string")
		expect(next.kind).toBe("string")
		expect(next.example).toBe("available")
	})

	it("seeds enum choices from an existing example", () => {
		const withExample: SchemaValue = { kind: "string", example: "pending" }
		const next = migrateKind(withExample, "enum")
		expect(next).toMatchObject({ kind: "enum", values: ["pending"] })
	})

	it("keeps numeric constraints between integer and number", () => {
		const numeric: SchemaValue = { kind: "number", constraints: { minimum: 1, maximum: 10 } }
		const next = migrateKind(numeric, "integer")
		expect(next).toMatchObject({ kind: "number", integer: true, constraints: { minimum: 1 } })
	})

	it("trades options between composition kinds", () => {
		const options = [{ kind: "string" } as SchemaValue, { kind: "number" } as SchemaValue]
		const oneOf: SchemaValue = { kind: "oneOf", options }
		const next = migrateKind(oneOf, "anyOf")
		expect(next).toMatchObject({ kind: "anyOf", options })
	})

	it("folds a composition's first option into not, and back out", () => {
		const oneOf: SchemaValue = { kind: "oneOf", options: [{ kind: "string" }, { kind: "number" }] }
		const notValue = migrateKind(oneOf, "not")
		expect(notValue).toMatchObject({ kind: "not", value: { kind: "string" } })
		const back = migrateKind(notValue, "allOf")
		expect(back).toMatchObject({ kind: "allOf", options: [{ kind: "string" }] })
	})

	it("gives brand-new kinds usable templates, not husks", () => {
		const objectTemplate = templateFor("object")
		const arrayTemplate = templateFor("array")
		const enumTemplate = templateFor("enum")
		expect(objectTemplate.kind).toBe("object")
		if (objectTemplate.kind !== "object") throw new Error("unreachable")
		expect(objectTemplate.properties.length).toBeGreaterThan(0)
		expect(arrayTemplate.kind).toBe("array")
		if (arrayTemplate.kind !== "array") throw new Error("unreachable")
		expect(arrayTemplate.items).toBeTruthy()
		expect(enumTemplate.kind).toBe("enum")
		if (enumTemplate.kind !== "enum") throw new Error("unreachable")
		expect(enumTemplate.values.length).toBeGreaterThan(0)
	})

	it("is a no-op when the kind does not change", () => {
		const value: SchemaValue = { kind: "string", constraints: { minLength: 2 } }
		expect(migrateKind(value, "string")).toBe(value)
	})

	it("round-trips object → array → object", () => {
		const back = migrateKind(migrateKind(described, "array"), "object")
		expect(back).toMatchObject({ kind: "object", description: "A pet" })
		if (back.kind !== "object") throw new Error("unreachable")
		expect(back.properties).toEqual(described.properties)
	})

	it("kindTagOf distinguishes integer from number", () => {
		expect(kindTagOf({ kind: "number", integer: true })).toBe("integer")
		expect(kindTagOf({ kind: "number" })).toBe("number")
	})
})
