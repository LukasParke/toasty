import { describe, expect, it } from "vitest"
import { fuzzyFilter, fuzzyScore } from "./fuzzy"

describe("fuzzyScore", () => {
	it("returns -1 when the query cannot match", () => {
		expect(fuzzyScore("zzz", "pet store")).toBe(-1)
	})

	it("returns 0 for empty queries", () => {
		expect(fuzzyScore("", "anything")).toBe(0)
	})

	it("ranks substring hits at the start higher than later hits", () => {
		const early = fuzzyScore("pet", "pet store")
		const late = fuzzyScore("store", "the pet store")
		expect(early).toBeGreaterThan(late)
	})

	it("rewards word-boundary and consecutive matches", () => {
		const boundary = fuzzyScore("sp", "my_spec_pet")
		const scattered = fuzzyScore("sp", "s_o_m_e_p")
		expect(boundary).toBeGreaterThan(scattered)
	})
})

describe("fuzzyFilter", () => {
	const items = [
		{ id: 1, name: "Pet" },
		{ id: 2, name: "NewPet" },
		{ id: 3, name: "Error" },
	]

	it("passes everything through on blank queries", () => {
		expect(fuzzyFilter(items, "  ", (item) => item.name)).toEqual(items)
	})

	it("filters and ranks by best score", () => {
		const result = fuzzyFilter(items, "pet", (item) => item.name)
		expect(result[0]).toBe(items[0])
		expect(result.map((item) => item.id)).toContain(2)
		expect(result.map((item) => item.name)).not.toContain("Error")
	})
})
