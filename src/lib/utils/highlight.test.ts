import { describe, expect, it } from "vitest"
import { highlightSpec } from "./highlight"

describe("highlightSpec yaml", () => {
	it("marks keys, strings, numbers and literals distinctly", () => {
		const html = highlightSpec('name: "Widget 9000"\ncount: 42\nactive: true\n', "yaml")
		expect(html).toContain('tok-key">name</span>')
		expect(html).toContain('tok-str">"Widget 9000"</span>')
		expect(html).toContain('tok-num">42</span>')
		expect(html).toContain('tok-lit">true</span>')
	})

	it("treats full-line comments as comments", () => {
		const html = highlightSpec("# toast settings\nopenapi: 3.1.0", "yaml")
		expect(html).toContain('tok-com"># toast settings</span>')
		expect(html).toContain('tok-key">openapi</span>')
	})

	it("keeps quoted strings containing colons as strings, not keys", () => {
		const html = highlightSpec('url: "https://api.example.com:8443/v1"', "yaml")
		expect(html).toContain('tok-str">"https://api.example.com:8443/v1"</span>')
		expect(html).not.toContain('tok-key">"https')
	})

	it("escapes HTML in values", () => {
		const html = highlightSpec("pattern: <script>alert(1)</script>", "yaml")
		expect(html).not.toContain("<script>")
		expect(html).toContain("&lt;script&gt;")
	})

	it("colors quoted keys as keys", () => {
		const html = highlightSpec('"200":\n  description: ok', "yaml")
		expect(html).toContain('tok-key">"200"</span>')
	})
})

describe("highlightSpec json", () => {
	it("distinguishes keys from string values by colon", () => {
		const html = highlightSpec('{\n  "name": "Pet",\n  "count": 7,\n  "ok": true\n}', "json")
		expect(html).toContain('tok-key">"name"</span>')
		expect(html).toContain('tok-str">"Pet"</span>')
		expect(html).toContain('tok-num">7</span>')
		expect(html).toContain('tok-lit">true</span>')
	})

	it("honors escaped quotes inside strings", () => {
		const html = highlightSpec('{"a": "say \\"hi\\""}', "json")
		expect(html).toContain('tok-str">"say \\"hi\\""</span>')
	})

	it("caps runaway output with a crumb note", () => {
		const big = Array.from({ length: 3100 }, (_, i) => `key${i}: ${i}`).join("\n")
		const html = highlightSpec(big, "yaml")
		expect(html).toContain("more lines")
	})
})
