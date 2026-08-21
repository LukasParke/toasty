/** Line-oriented tokenizer for YAML/JSON → safe HTML spans. Handles quoted strings
 *  with escapes, keys, comments, flow collections, numbers, literals, and YAML
 *  anchors/tags. */

const ESCAPE: Record<string, string> = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
}

function escapeHtml(text: string): string {
	return text.replace(/[&<>]/g, (char) => ESCAPE[char] ?? char)
}

const MAX_LINES = 3000

type TokenClass = "key" | "str" | "num" | "lit" | "com" | "pun" | "anchor"

function span(cls: TokenClass, content: string): string {
	return `<span class="tok-${cls}">${content}</span>`
}

const NUMBER = /^-?\d+(\.\d+)?([eE][+-]?\d+)?/
const LITERAL = /^(true|false|null)(?=[\s,:\]}]|$)/
const YAML_KEY = /^([^#:{}[\],&*!'"][^:]*?)(:)(?=\s|$)/

function tokenizeYamlLine(line: string, emit: (cls: TokenClass, text: string) => void, emitPlain: (text: string) => void): void {
	let pos = 0

	while (pos < line.length) {
		const spaces = /^\s+/.exec(line.slice(pos))
		if (spaces) {
			emitPlain(spaces[0])
			pos += spaces[0].length
			continue
		}

		const rest = line.slice(pos)

		if (rest.startsWith("#")) {
			emit("com", rest)
			return
		}

		if (rest.startsWith('"') || rest.startsWith("'")) {
			const quote = rest[0]
			let end = 1
			while (end < rest.length) {
				if (quote === '"' && rest[end] === "\\") {
					end += 2
					continue
				}
				if (rest[end] === quote) break
				end += 1
			}
			const token = rest.slice(0, Math.min(end + 1, rest.length))
			if (/^\s*:/.test(rest.slice(token.length))) emit("key", token)
			else emit("str", token)
			pos += token.length
			continue
		}

		const key = YAML_KEY.exec(rest)
		if (key) {
			emit("key", key[1])
			emit("pun", key[2])
			pos += key[0].length
			continue
		}

		const anchor = /^[&*][\w.-]+/.exec(rest)
		if (anchor) {
			emit("anchor", anchor[0])
			pos += anchor[0].length
			continue
		}
		if (rest.startsWith("!")) {
			const tag = /^[!\w.-]+/.exec(rest)![0]
			emit("anchor", tag)
			pos += tag.length
			continue
		}

		if ("{}[],".includes(rest[0])) {
			emit("pun", rest[0])
			pos += 1
			continue
		}
		if (rest.startsWith("- ") || rest === "-") {
			emit("pun", "-")
			emitPlain(rest.slice(1))
			return
		}

		const literal = LITERAL.exec(rest)
		if (literal) {
			emit("lit", literal[1])
			pos += literal[1].length
			continue
		}

		const number = NUMBER.exec(rest)
		if (number) {
			emit("num", number[0])
			pos += number[0].length
			continue
		}

		const plain = /^[^#:{}[\],&*!'"]+|^[:{}[\],&*!'"]/.exec(rest)
		emitPlain(plain ? plain[0] : rest[0])
		pos += plain ? plain[0].length : 1
	}
}

function tokenizeJsonLine(line: string, emit: (cls: TokenClass, text: string) => void, emitPlain: (text: string) => void): void {
	let pos = 0

	while (pos < line.length) {
		const spaces = /^\s+/.exec(line.slice(pos))
		if (spaces) {
			emitPlain(spaces[0])
			pos += spaces[0].length
			continue
		}

		const rest = line.slice(pos)

		if (rest.startsWith('"')) {
			let end = 1
			while (end < rest.length) {
				if (rest[end] === "\\") {
					end += 2
					continue
				}
				if (rest[end] === '"') break
				end += 1
			}
			const token = rest.slice(0, Math.min(end + 1, rest.length))
			emit(/^\s*:/.test(rest.slice(token.length)) ? "key" : "str", token)
			pos += token.length
			continue
		}

		const literal = LITERAL.exec(rest)
		if (literal) {
			emit("lit", literal[1])
			pos += literal[1].length
			continue
		}

		const number = NUMBER.exec(rest)
		if (number) {
			emit("num", number[0])
			pos += number[0].length
			continue
		}

		if ("{}[]:".includes(rest[0])) {
			emit("pun", rest[0])
			pos += 1
			continue
		}

		emitPlain(rest[0])
		pos += 1
	}
}

export function highlightSpec(rawText: string, format: "yaml" | "json"): string {
	const lines = rawText.split("\n")
	const bounded = lines.length > MAX_LINES ? lines.slice(0, MAX_LINES) : lines
	const rendered = bounded.map((line) => {
		const parts: string[] = []
		const emit = (cls: TokenClass, text: string) => parts.push(span(cls, escapeHtml(text)))
		const emitPlain = (text: string) => parts.push(escapeHtml(text))
		if (format === "json") tokenizeJsonLine(line, emit, emitPlain)
		else tokenizeYamlLine(line, emit, emitPlain)
		return parts.join("")
	})
	if (lines.length > MAX_LINES) {
		rendered.push(span("com", `… ${lines.length - MAX_LINES} more lines (download to see the whole loaf)`))
	}
	return rendered.join("\n")
}
