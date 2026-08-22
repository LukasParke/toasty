import { describe, expect, it } from "vitest"
import { collectRefs, walkSchemaValue } from "$lib/model/walk"
import type { SchemaValue } from "$lib/model/types"

const tree: SchemaValue = {
	kind: "object",
	properties: [
		{ id: "a", name: "self", required: true, value: { kind: "ref", targetId: "cmp_1" } },
		{
			id: "b",
			name: "list",
			required: false,
			value: { kind: "array", items: { kind: "ref", targetId: "cmp_2" } },
		},
	],
	additionalProperties: { kind: "ref", targetId: "cmp_1" },
}

describe("walkSchemaValue", () => {
	it("visits every node including nested items and additionalProperties", () => {
		const kinds: string[] = []
		walkSchemaValue(tree, (value) => kinds.push(value.kind))
		expect(kinds).toEqual(["object", "ref", "array", "ref", "ref"])
	})

	it("walks composition options and not-values", () => {
		const value: SchemaValue = {
			kind: "oneOf",
			options: [{ kind: "string" }, { kind: "not", value: { kind: "number" } }],
		}
		const kinds: string[] = []
		walkSchemaValue(value, (entry) => kinds.push(entry.kind))
		expect(kinds).toEqual(["oneOf", "string", "not", "number"])
	})
})

describe("collectRefs", () => {
	it("deduplicates repeated targets", () => {
		expect(collectRefs(tree)).toEqual(new Set(["cmp_1", "cmp_2"]))
	})

	it("returns an empty set for ref-free trees", () => {
		expect(collectRefs({ kind: "boolean" }).size).toBe(0)
	})
})
