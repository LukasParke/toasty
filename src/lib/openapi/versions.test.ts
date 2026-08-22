import { describe, expect, it } from "vitest"
import { isOpenApiVersion, OPENAPI_VERSION_LIST, VERSION_CONFIGS } from "./versions"

describe("version configs", () => {
	it("covers every selectable version", () => {
		for (const version of OPENAPI_VERSION_LIST) {
			expect(VERSION_CONFIGS[version].displayName).toBeTruthy()
			expect(VERSION_CONFIGS[version].formats.string.length).toBeGreaterThan(0)
		}
	})

	it("only 3.1 supports the null type", () => {
		expect(VERSION_CONFIGS["3.1.0"].supportsNullType).toBe(true)
		expect(VERSION_CONFIGS["3.0.3"].supportsNullType).toBe(false)
		expect(VERSION_CONFIGS["2.0"].supportsNullType).toBe(false)
	})

	it("only 3.0 has the legacy nullable flag", () => {
		expect(VERSION_CONFIGS["3.0.3"].supportsNullableFlag).toBe(true)
		expect(VERSION_CONFIGS["3.1.0"].supportsNullableFlag).toBe(false)
	})

	it("guards unknown versions", () => {
		expect(isOpenApiVersion("4.0.0")).toBe(false)
		expect(isOpenApiVersion("3.1.0")).toBe(true)
	})
})
