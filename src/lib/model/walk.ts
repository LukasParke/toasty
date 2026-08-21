import type { SchemaValue } from "./types";

type SchemaVisitor = (value: SchemaValue) => void;

/** Depth-first walk of every SchemaValue node in the tree (including refs as leaves). */
export function walkSchemaValue(
  value: SchemaValue,
  visit: SchemaVisitor,
): void {
  visit(value);
  switch (value.kind) {
    case "array":
      if (value.items) walkSchemaValue(value.items, visit);
      break;
    case "object":
      for (const property of value.properties)
        walkSchemaValue(property.value, visit);
      if (
        value.additionalProperties &&
        typeof value.additionalProperties !== "boolean"
      ) {
        walkSchemaValue(value.additionalProperties, visit);
      }
      break;
    case "oneOf":
    case "anyOf":
    case "allOf":
      for (const option of value.options) walkSchemaValue(option, visit);
      break;
    case "not":
      walkSchemaValue(value.value, visit);
      break;
    default:
      break;
  }
}

/** All entity ids referenced via `kind: 'ref'` anywhere in the tree (deduplicated). */
export function collectRefs(value: SchemaValue): Set<string> {
  const refs = new Set<string>();
  walkSchemaValue(value, (v) => {
    if (v.kind === "ref") refs.add(v.targetId);
  });
  return refs;
}
