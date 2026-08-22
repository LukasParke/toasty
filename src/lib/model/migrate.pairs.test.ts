import { describe, expect, it } from "vitest";
import { migrateKind, kindTagOf, templateFor, type KindTag } from "./migrate";
import type { SchemaValue } from "./types";

const KINDS: KindTag[] = [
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
];

function sampleOf(kind: KindTag): SchemaValue {
  const base = templateFor(kind);
  return { ...base, description: `desc-${kind}` };
}

describe("exhaustive kind-pair migration sweep", () => {
  // Every source kind × every target kind must produce a well-formed value of
  // the target kind while carrying the description meta through.
  for (const fromKind of KINDS) {
    for (const toKind of KINDS) {
      it(`${fromKind} → ${toKind}`, () => {
        const next = migrateKind(sampleOf(fromKind), toKind);
        expect(next.description).toBe(`desc-${fromKind}`);
        if (toKind === "integer") expect(kindTagOf(next)).toBe("integer");
        else if (kindTagOf(next) !== toKind)
          throw new Error(`expected ${toKind}, got ${kindTagOf(next)}`);
      });
    }
  }

  it("sweep is exhaustive over the tag list", () => {
    expect(KINDS.length).toBe(13);
  });
});
