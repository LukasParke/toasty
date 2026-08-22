import { describe, expect, it } from "vitest"
import { migrateKind, kindTagOf, templateFor } from "./migrate"
import type { SchemaValue } from "./types"

describe("migrateKind gap coverage", () => {
	it("lands unknown targets on templates carrying meta", () => {
		const value: SchemaValue = { kind: "boolean", description: "flag", example: true }
		const next = migrateKind(value, "number")
		expect(next).toMatchObject({ kind: "number", description: "flag" })
	})

	it("moves booleans to null keeping meta", () => {
		const value: SchemaValue = { kind: "boolean", title: "Flag" }
		const next = migrateKind(value, "null")
		expect(next).toMatchObject({ kind: "null", title: "Flag" })
	})

	it("wraps scalars into compositions as a single option", () => {
		const scalar: SchemaValue = { kind: "string", description: "s" }
		const next = migrateKind(scalar, "oneOf")
		expect(next).toMatchObject({ kind: "oneOf", description: "s" })
		if (next.kind !== "oneOf") throw new Error("unreachable")
		expect(next.options).toEqual([{ kind: "string" }])
	})

	it("unwraps objects into compositions too", () => {
		const object: SchemaValue = { kind: "object", properties: [] }
		const next = migrateKind(object, "anyOf")
		if (next.kind !== "anyOf") throw new Error("unreachable")
		expect(next.options[0]).toMatchObject({ kind: "object" })
	})

	it("keeps not-values stable across re-selection", () => {
		const notValue: SchemaValue = { kind: "not", value: { kind: "number" }, description: "d" }
		expect(migrateKind(notValue, "not")).toBe(notValue)
	})

	it("folds arrays into not using their template shape", () => {
		const array: SchemaValue = { kind: "array", items: { kind: "string" } }
		const next = migrateKind(array, "not")
		expect(next.kind).toBe("not")
		if (next.kind !== "not") throw new Error("unreachable")
		expect(next.value.kind).toBe("array")
	})

	it("gives refs an empty picker state with meta intact", () => {
		const object: SchemaValue = { kind: "object", description: "will be linked", properties: [] }
		const next = migrateKind(object, "ref")
		expect(next).toMatchObject({ kind: "ref", targetId: "", description: "will be linked" })
	})

	it("falls back to templates when leaving enums without values", () => {
		const emptyEnum: SchemaValue = { kind: "enum", values: [] }
		const next = migrateKind(emptyEnum, "integer")
		expect(next).toMatchObject({ kind: "number", integer: true })
	})

	it("kindTagOf and templateFor behave for every tag", () => {
		for (const tag of ["ref", "string", "integer", "number", "boolean", "null", "enum", "array", "object", "oneOf", "anyOf", "allOf", "not"] as const) {
			const template = templateFor(tag)
			expect(kindTagOf(template)).toBe(tag === "integer" ? "integer" : tag)
		}
	})
})
