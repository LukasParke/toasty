import type { CompositionOperator, ObjectProperty, SchemaValue } from "./types"
import { newId } from "./id"

/** The kind selector's tags — `integer` maps onto the number kind. */
export type KindTag =
	| "ref"
	| "string"
	| "integer"
	| "number"
	| "boolean"
	| "null"
	| "enum"
	| "array"
	| "object"
	| "oneOf"
	| "anyOf"
	| "allOf"
	| "not"

export const KIND_TAGS: KindTag[] = [
	"ref",
	"string",
	"integer",
	"number",
	"boolean",
	"null",
	"enum",
	"array",
	"object",
	"oneOf",
	"anyOf",
	"allOf",
	"not",
]

const COMPOSITIONS: CompositionOperator[] = ["oneOf", "anyOf", "allOf"]

export function kindTagOf(value: SchemaValue): KindTag {
	if (value.kind === "number") return value.integer ? "integer" : "number"
	return value.kind
}

function metaOf(value: SchemaValue): Partial<SchemaValue> {
	const meta: Record<string, unknown> = {}
	for (const key of ["title", "description", "deprecated", "readOnly", "writeOnly", "example", "default"] as const) {
		if (value[key] !== undefined) meta[key] = value[key]
	}
	return meta as Partial<SchemaValue>
}

function templateProperties(): ObjectProperty[] {
	return [{ id: newId("prop_"), name: "name", required: true, value: { kind: "string" } }]
}

/** Fresh starter content for a kind, so new nodes are never empty husks. */
export function templateFor(kind: KindTag): SchemaValue {
	switch (kind) {
		case "ref":
			return { kind: "ref", targetId: "" }
		case "integer":
			return { kind: "number", integer: true }
		case "enum":
			return { kind: "enum", values: ["optionA", "optionB"] }
		case "array":
			return { kind: "array", items: { kind: "string" } }
		case "object":
			return { kind: "object", properties: templateProperties() }
		case "not":
			return { kind: "not", value: { kind: "string" } }
		case "oneOf":
		case "anyOf":
		case "allOf":
			return { kind, options: [] }
		default:
			return { kind } as SchemaValue
	}
}

function stripMeta(value: SchemaValue): SchemaValue {
	const clone = { ...(value as unknown as Record<string, unknown>) }
	for (const key of ["title", "description", "deprecated", "readOnly", "writeOnly", "example", "default"]) {
		delete clone[key]
	}
	return clone as unknown as SchemaValue
}

/**
 * Converts a value to a new kind without destroying information where the kinds
 * have anything in common:
 *  - shared meta (title, description, example, …) always survives;
 *  - numeric ↔ numeric keeps constraints; string keeps string constraints;
 *  - enum → string rescues the first value as an example, string → enum seeds
 *    choices from the example/default;
 *  - object → array wraps the whole object as the item shape (and back);
 *  - oneOf/anyOf/allOf trade places keeping their options; → not folds the
 *    first option/value inside; not → composition unwraps it.
 * Everything else lands on that kind's template. Undo (⌘Z) always covers you.
 */
export function migrateKind(old: SchemaValue, kind: KindTag): SchemaValue {
	if (kind === kindTagOf(old)) return old

	const meta = metaOf(old)
	const base = templateFor(kind)

	switch (kind) {
		case "ref":
			return { ...meta, kind: "ref", targetId: "" } as SchemaValue

		case "string": {
			if (old.kind === "enum") {
				const first = old.values.find((entry) => entry !== null)
				return { ...base, ...meta, example: old.example ?? first } as SchemaValue
			}
			if (old.kind === "string") return old
			return { ...base, ...meta } as SchemaValue
		}

		case "integer":
		case "number": {
			if (old.kind === "number") {
				// number↔integer: keep constraints, just flip the integral flag
				return {
					...meta,
					kind: "number",
					integer: kind === "integer",
					constraints: old.constraints,
				} as SchemaValue
			}
			return { ...base, ...meta } as SchemaValue
		}

		case "boolean":
		case "null":
			return { ...base, ...meta } as SchemaValue

		case "enum": {
			if (old.kind === "enum") return old
			const seed = old.example ?? old.default
			return {
				...base,
				...meta,
				values: seed !== undefined && seed !== null ? [seed as string | number | boolean] : [],
			} as SchemaValue
		}

		case "array": {
			if (old.kind === "array") return old
			if (old.kind === "object") {
				// the entire object becomes the item shape — nothing is lost
				return { ...meta, kind: "array", items: stripMeta(old) } as SchemaValue
			}
			return { ...base, ...meta } as SchemaValue
		}

		case "object": {
			if (old.kind === "object") return old
			if (old.kind === "array" && old.items?.kind === "object") {
				// unwrap the item shape back into properties
				const unwrapped = stripMeta(old.items) as Extract<SchemaValue, { kind: "object" }>
				return { ...meta, kind: "object", properties: unwrapped.properties } as SchemaValue
			}
			return { ...base, ...meta } as SchemaValue
		}

		case "oneOf":
		case "anyOf":
		case "allOf": {
			if (old.kind === "oneOf" || old.kind === "anyOf" || old.kind === "allOf") {
				return { ...meta, kind, options: old.options, ...(old.discriminator ? { discriminator: old.discriminator } : {}) } as SchemaValue
			}
			if (old.kind === "not") {
				return { ...meta, kind, options: [old.value] } as SchemaValue
			}
			if (old.kind === "array" || old.kind === "object") {
				return { ...meta, kind, options: [stripMeta(old)] } as SchemaValue
			}
			if (old.kind !== 'ref') {
				return { ...meta, kind, options: [stripMeta(old)] } as SchemaValue
			}
			return { ...base, ...meta } as SchemaValue
		}

		case "not": {
			if (old.kind === "not") return old
			if ((old.kind === "oneOf" || old.kind === "anyOf" || old.kind === "allOf") && old.options[0]) {
				return { ...meta, kind: "not", value: old.options[0] } as SchemaValue
			}
			return { ...meta, kind: "not", value: stripMeta(templateFor(kindTagOf(old))) } as SchemaValue
		}
	}
}
