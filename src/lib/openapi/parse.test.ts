import { describe, expect, it } from "vitest"
import { parseSpecText } from "./parse"

describe("parseSpecText", () => {
	it("parses JSON by extension even when YAML-ish inside", () => {
		const result = parseSpecText('{"openapi": "3.1.0"}', "spec.json")
		expect(result.format).toBe("json")
		expect(result.data).toEqual({ openapi: "3.1.0" })
	})

	it("parses JSON by content when extension is ambiguous", () => {
		const result = parseSpecText('{"a":1}', "spec.txt")
		expect(result.format).toBe("json")
	})

	it("parses YAML and reports the format", () => {
		const result = parseSpecText("openapi: 3.1.0\ninfo:\n  title: Hi", "spec.yaml")
		expect(result.format).toBe("yaml")
		expect(result.data).toMatchObject({ openapi: "3.1.0", info: { title: "Hi" } })
	})

	it("rejects empty files", () => {
		expect(() => parseSpecText("   \n", "x.yaml")).toThrow(/empty/)
	})

	it("wraps JSON syntax errors with the file name", () => {
		expect(() => parseSpecText("{nope", "x.json")).toThrow(/x\.json.*invalid JSON/)
	})

	it("wraps YAML syntax errors with the file name", () => {
		expect(() => parseSpecText("a:\n- b\nc: [", "x.yaml")).toThrow(/x\.yaml/)
	})
})
