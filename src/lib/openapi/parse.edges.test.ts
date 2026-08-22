import { describe, expect, it } from "vitest"
import { parseSpecText } from "./parse"

describe("parser edge arms", () => {
	it("treats array-rooted documents as json", () => {
		const result = parseSpecText("[1,2]", "root.json")
		expect(result.data).toEqual([1, 2])
	})

	it("parses single-quoted yaml scalars", () => {
		const result = parseSpecText("openapi: '3.0.3'", "q.yaml")
		expect(result.data).toEqual({ openapi: "3.0.3" })
	})
})
