import { describe, expect, it } from "vitest";
import { parse as parseYaml } from "yaml";
import {
  generateSpec,
  serializeSpec,
  relativeFileRef,
  type SpecObject,
} from "./generate";
import { importSpecDocument } from "./import";
import type {
  ContentState,
  DocumentEntity,
  OperationEntity,
} from "$lib/model/types";

interface SchemaSpec {
  $ref?: string;
  type?: string;
  format?: string;
  nullable?: boolean;
  properties?: Record<string, SchemaSpec>;
  items?: SchemaSpec;
  enum?: unknown[];
}
interface ResponseSpec {
  description?: string;
  content?: Record<string, { schema: SchemaSpec }>;
}
interface OperationSpec {
  summary?: string;
  tags?: string[];
  parameters?: {
    $ref?: string;
    name?: string;
    in?: string;
    schema?: SchemaSpec;
  }[];
  requestBody?: { content: Record<string, { schema: SchemaSpec }> };
  responses?: Record<string, ResponseSpec>;
}

function schemasOf(spec: SpecObject): Record<string, SchemaSpec> {
  const components = spec.components as
    | { schemas?: Record<string, SchemaSpec> }
    | undefined;
  return components?.schemas ?? {};
}

function operationOf(
  spec: SpecObject,
  path: string,
  method: string,
): OperationSpec {
  const paths = spec.paths as Record<string, Record<string, OperationSpec>>;
  return paths[path][method];
}

function fixture(): ContentState {
  const docId = "doc_main";
  const petId = "cmp_pet";
  const tagId = "cmp_tag";
  const limitId = "prm_limit";
  const listPathId = "path_list";
  const getId = "op_get";
  return {
    documents: {
      [docId]: {
        kind: "document",
        id: docId,
        name: "openapi.yaml",
        openApiVersion: "3.1.0",
        info: { title: "Test API", version: "2.5.0" },
        servers: [{ url: "https://api.test.dev" }],
        securitySchemes: {},
        security: [],
      },
    },
    components: {
      [petId]: {
        kind: "component",
        id: petId,
        documentId: docId,
        name: "Pet",
        value: {
          kind: "object",
          properties: [
            {
              id: "p1",
              name: "name",
              required: true,
              value: { kind: "string", constraints: { minLength: 1 } },
            },
            {
              id: "p2",
              name: "tag",
              required: false,
              value: { kind: "ref", targetId: tagId },
            },
          ],
        },
      },
      [tagId]: {
        kind: "component",
        id: tagId,
        documentId: docId,
        name: "Tag",
        value: {
          kind: "object",
          properties: [
            {
              id: "p3",
              name: "label",
              required: true,
              value: { kind: "string" },
            },
          ],
        },
      },
    },
    parameters: {
      [limitId]: {
        kind: "parameter",
        id: limitId,
        documentId: docId,
        name: "limit",
        in: "query",
        required: false,
        value: { kind: "number", integer: true },
      },
    },
    paths: {
      [listPathId]: {
        kind: "path",
        id: listPathId,
        documentId: docId,
        path: "/pets",
        operationIds: { get: getId },
      },
    },
    operations: {
      [getId]: {
        kind: "operation",
        id: getId,
        pathId: listPathId,
        method: "get",
        tags: ["pets"],
        summary: "List pets",
        parameterIds: [limitId],
        responses: [
          {
            id: "res_1",
            status: "200",
            description: "OK",
            content: {
              "application/json": {
                value: {
                  kind: "array",
                  items: { kind: "ref", targetId: petId },
                },
              },
            },
          },
        ],
      },
    },
  };
}

describe("generateSpec", () => {
  it("emits version, servers and info", () => {
    const spec = generateSpec(fixture(), "doc_main");
    expect(spec.openapi).toBe("3.1.0");
    expect((spec.info as { title: string }).title).toBe("Test API");
    expect(spec.servers).toEqual([{ url: "https://api.test.dev" }]);
  });

  it("serializes refs to JSON pointers by component name", () => {
    const spec = generateSpec(fixture(), "doc_main");
    expect(schemasOf(spec).Pet.properties?.tag.$ref).toBe(
      "#/components/schemas/Tag",
    );
  });

  it("references parameters through components", () => {
    const spec = generateSpec(fixture(), "doc_main");
    expect(operationOf(spec, "/pets", "get").parameters?.[0].$ref).toBe(
      "#/components/parameters/limit",
    );
  });

  it("maps response content media types", () => {
    const spec = generateSpec(fixture(), "doc_main");
    const response = operationOf(spec, "/pets", "get").responses?.["200"];
    expect(response?.content?.["application/json"].schema.items?.$ref).toBe(
      "#/components/schemas/Pet",
    );
  });

  it("points cross-document refs at relative files", () => {
    const content = fixture();
    const sharedDoc: DocumentEntity = {
      kind: "document",
      id: "doc_shared",
      name: "common/common.yaml",
      openApiVersion: "3.1.0",
      info: { title: "Shared", version: "1.0.0" },
      servers: [],
      securitySchemes: {},
      security: [],
    };
    content.documents["doc_shared"] = sharedDoc;
    content.components["cmp_shared"] = {
      kind: "component",
      id: "cmp_shared",
      documentId: "doc_shared",
      name: "Shared",
      value: { kind: "string" },
    };
    const pet = content.components["cmp_pet"];
    if (pet.value.kind !== "object")
      throw new Error("fixture Pet must be an object schema");
    content.components["cmp_pet"] = {
      ...pet,
      value: {
        kind: "object",
        properties: [
          ...pet.value.properties,
          {
            id: "p4",
            name: "meta",
            required: false,
            value: { kind: "ref", targetId: "cmp_shared" },
          },
        ],
      },
    };
    const spec = generateSpec(content, "doc_main");
    expect(schemasOf(spec).Pet.properties?.meta.$ref).toBe(
      "./common/common.yaml#/components/schemas/Shared",
    );
  });

  it("collapses oneOf[T, null] to nullable for 3.0 documents", () => {
    const content = fixture();
    content.documents["doc_main"].openApiVersion = "3.0.3";
    const pet = content.components["cmp_pet"];
    if (pet.value.kind !== "object")
      throw new Error("fixture Pet must be an object schema");
    pet.value.properties[0].value = {
      kind: "oneOf",
      options: [{ kind: "string" }, { kind: "null" }],
    };
    const nameSchema = schemasOf(generateSpec(content, "doc_main")).Pet
      .properties?.name;
    expect(nameSchema?.type).toBe("string");
    expect(nameSchema?.nullable).toBe(true);
    expect(nameSchema && "oneOf" in nameSchema).toBe(false);
  });

  it("exports Swagger 2.0 with definitions and body parameters", () => {
    const content = fixture();
    content.documents["doc_main"].openApiVersion = "2.0";
    const operation = content.operations["op_get"] as OperationEntity;
    content.operations["op_get"] = {
      ...operation,
      requestBody: {
        required: true,
        content: {
          "application/json": { value: { kind: "ref", targetId: "cmp_tag" } },
        },
      },
    };
    const spec = generateSpec(content, "doc_main");
    expect(spec.swagger).toBe("2.0");
    expect(Object.keys(spec.definitions as Record<string, unknown>)).toEqual([
      "Pet",
      "Tag",
    ]);
    const parameters = operationOf(spec, "/pets", "get").parameters ?? [];
    expect(parameters.some((parameter) => parameter.in === "body")).toBe(true);
  });
});

describe("serializeSpec / round-trip", () => {
  it("produces parseable YAML and JSON", () => {
    const spec = generateSpec(fixture(), "doc_main");
    expect(serializeSpec(spec, "yaml")).toContain("openapi: 3.1.0");
    expect(JSON.parse(serializeSpec(spec, "json"))).toEqual(spec);
  });

  it("round-trips through the importer byte-identically", () => {
    const original = fixture();
    const yamlText = serializeSpec(generateSpec(original, "doc_main"), "yaml");
    const result = importSpecDocument(
      {
        documents: {},
        components: {},
        paths: {},
        operations: {},
        parameters: {},
      },
      "openapi.yaml",
      parseYaml(yamlText),
    );
    expect(result.summary.paths).toBe(1);
    expect(result.summary.operations).toBe(1);
    expect(result.summary.components).toBe(2);
    const names = Object.values(result.content.components)
      .map((component) => component.name)
      .sort();
    expect(names).toEqual(["Pet", "Tag"]);
    const regenerated = serializeSpec(
      generateSpec(result.content, result.documentId),
      "yaml",
    );
    expect(regenerated).toBe(yamlText);
  });
});

describe("relativeFileRef", () => {
  it.each([
    ["openapi.yaml", "common.yaml", "./common.yaml"],
    ["specs/api.yaml", "common.yaml", "../common.yaml"],
    ["a/b/api.yaml", "a/b/shared.yaml", "./shared.yaml"],
  ])("%s -> %s = %s", (from, to, expected) => {
    expect(relativeFileRef(from, to)).toBe(expected);
  });
});
