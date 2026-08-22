import { describe, expect, it } from "vitest"
import { highlightSpec } from "./highlight"

describe("highlighter gap coverage", () => {
	it("dims yaml anchors and tags", () => {
		const html = highlightSpec("base: &anchor\ninherits: *anchor\ntype: !custom string", "yaml")
		expect(html).toContain("tok-anchor")
		expect(html.match(/tok-anchor/g)?.length).toBeGreaterThanOrEqual(3)
	})

	it("colors flow punctuation and block sequence dashes", () => {
		const html = highlightSpec("list:\n  - one\n  - two\nmap: {a: 1, b: 2}", "yaml")
		expect(html).toContain('tok-pun">-</span>')
		expect(html).toContain('tok-pun">{</span>')
	})

	it("survives unterminated quotes without hanging", () => {
		const html = highlightSpec('text: "never closed', "yaml")
		expect(html).toContain("never closed")
	})

	it("tokenizes json punctuation and trailing literals", () => {
		const html = highlightSpec('{"a": [true, null, 1.5e3]}', "json")
		expect(html).toContain('tok-pun">[</span>')
		expect(html).toContain('tok-pun">]</span>')
		expect(html).toContain("tok-lit")
		expect(html).toContain("tok-num")
	})

	it("handles json numbers with exponents", () => {
		const html = highlightSpec('{ "v": -2.5E-2 }', "json")
		expect(html).toContain("tok-num")
	})
})
