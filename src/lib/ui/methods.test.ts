import { describe, expect, it, vi } from "vitest"
import { METHOD_BADGE, methodLabel } from "$lib/ui/methods"
import { HTTP_METHODS } from "$lib/model/types"
import { newId } from "$lib/model/id"

describe("methods", () => {
	it("upper-cases every method label", () => {
		for (const method of HTTP_METHODS) expect(methodLabel(method)).toBe(method.toUpperCase())
	})
})

describe("newId fallback", () => {
	it("still generates unique ids when crypto.randomUUID is unavailable", () => {
		vi.stubGlobal("crypto", { getRandomValues: undefined })
		const a = newId()
		const b = newId()
		expect(a).not.toBe(b)
		expect(a.length).toBeGreaterThan(5)
		vi.unstubAllGlobals()
	})
})
