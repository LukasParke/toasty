import { describe, expect, it } from "vitest";
import { parse as parseYaml } from "yaml";
import { importSpecDocument, jsonToSchemaValue } from "./import";
import type { ContentState, SchemaValue } from "$lib/model/types";

const EMPTY: ContentState = {
  documents: {},
  components: {},
  paths: {},
  operations: {},
  parameters: {},
};

const SPEC_YAML = `
openapi: 3.0.3
info:
  title: Imported API
  version: 0.9.0
servers:
  - url: https://x.example.com
paths:
  /widgets:
    get:
      summary: List widgets
      parameters:
        - $ref: '#/components/parameters/limit'
      responses:
        '200':
          description: ok
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: '#/components/schemas/Widget'
    post:
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/Widget'
      responses:
        '201':
          description: created
components:
  schemas:
    Widget:
      type: object
      required: [name]
      properties:
        name:
          type: string
          nullable: true
        origin:
          $ref: './external.yaml#/components/schemas/Origin'
  parameters:
    limit:
      name: limit
      in: query
      schema:
        type: integer
        format: int32
`;

function refTarget(value: SchemaValue): string {
  return value.kind === "ref" ? value.targetId : "";
}

describe("importSpecDocument", () => {
  it("imports components, paths and operations", () => {
    const result = importSpecDocument(EMPTY, "api.yaml", parseYaml(SPEC_YAML));
    expect(result.summary.components).toBe(1);
    expect(result.summary.paths).toBe(1);
    expect(result.summary.operations).toBe(2);
    expect(result.content.documents[result.documentId].openApiVersion).toBe(
      "3.0.3",
    );
  });

  it("resolves internal refs to entity ids", () => {
    const result = importSpecDocument(EMPTY, "api.yaml", parseYaml(SPEC_YAML));
    const widget = Object.values(result.content.components)[0];
    const listOperation = Object.values(result.content.operations).find(
      (operation) => operation.method === "get",
    );
    const response = listOperation?.responses[0];
    const items = response?.content["application/json"].value;
    expect(items && items.kind === "array").toBe(true);
    if (items && items.kind === "array") {
      expect(items.items && refTarget(items.items)).toBe(widget.id);
    }
  });

  it("converts nullable:true into a union with null (with warning)", () => {
    const result = importSpecDocument(EMPTY, "api.yaml", parseYaml(SPEC_YAML));
    const widget = Object.values(result.content.components)[0];
    if (widget.value.kind !== "object")
      throw new Error("Widget must be an object schema");
    const name = widget.value.properties.find(
      (property) => property.name === "name",
    )?.value;
    expect(name?.kind).toBe("oneOf");
    if (name?.kind === "oneOf") {
      expect(name.options.map((option) => option.kind)).toEqual([
        "string",
        "null",
      ]);
    }
    expect(
      result.summary.warnings.some((warning) => warning.includes("nullable")),
    ).toBe(true);
  });

  it("preserves external pointers verbatim as unresolved refs", () => {
    const result = importSpecDocument(EMPTY, "api.yaml", parseYaml(SPEC_YAML));
    const widget = Object.values(result.content.components)[0];
    if (widget.value.kind !== "object")
      throw new Error("Widget must be an object schema");
    const origin = widget.value.properties.find(
      (property) => property.name === "origin",
    )?.value;
    expect(origin?.kind).toBe("ref");
    if (origin?.kind === "ref") {
      expect(origin.targetId).toBe("");
      expect(origin.unresolvedPointer).toBe(
        "./external.yaml#/components/schemas/Origin",
      );
    }
  });

  it("rejects Swagger 2.0 with a clear error", () => {
    expect(() =>
      importSpecDocument(EMPTY, "old.json", { swagger: "2.0", info: {} }),
    ).toThrow(/Swagger 2.0/);
  });
});

describe("jsonToSchemaValue", () => {
  const ctx = { schemaIds: {}, parameterIds: {}, warnings: [], fileName: "t" };

  it("maps typed primitives with constraints", () => {
    const value = jsonToSchemaValue(
      { type: "string", format: "uuid", minLength: 2 },
      ctx,
    );
    expect(value).toMatchObject({
      kind: "string",
      constraints: { format: "uuid", minLength: 2 },
    });
  });

  it("maps type arrays with null to anyOf unions", () => {
    const value = jsonToSchemaValue({ type: ["string", "null"] }, ctx);
    expect(value.kind).toBe("anyOf");
    if (value.kind === "anyOf")
      expect(value.options.map((option) => option.kind)).toEqual([
        "string",
        "null",
      ]);
  });

  it("maps composition keywords with discriminators", () => {
    const value = jsonToSchemaValue(
      {
        oneOf: [
          { $ref: "#/components/schemas/A" },
          { $ref: "#/components/schemas/B" },
        ],
        discriminator: { propertyName: "kind" },
      },
      ctx,
    );
    expect(value.kind).toBe("oneOf");
    if (value.kind === "oneOf")
      expect(value.discriminator?.propertyName).toBe("kind");
  });
});
