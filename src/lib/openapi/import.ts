import { newId } from "$lib/model/id";
import type {
  ComponentEntity,
  ContentState,
  DocumentEntity,
  EntityId,
  ImportSummary,
  NumberConstraints,
  ObjectProperty,
  ObjectConstraints,
  StringConstraints,
  ArrayConstraints,
  OpenApiVersion,
  OperationEntity,
  ParameterEntity,
  PathEntity,
  ResponseEntry,
  SchemaValue,
} from "$lib/model/types";
interface ResolveContext {
  schemaIds: Record<string, EntityId>;
  parameterIds: Record<string, EntityId>;
  warnings: string[];
  fileName: string;
}

function detectVersion(data: Record<string, unknown>): OpenApiVersion {
  const openapi = typeof data.openapi === "string" ? data.openapi : undefined;
  if (openapi?.startsWith("3.1")) return "3.1.0";
  if (openapi?.startsWith("3.0")) return "3.0.3";
  if (data.swagger === "2.0") {
    throw new Error(
      "Swagger 2.0 import is not supported — convert the document to OpenAPI 3.x first",
    );
  }
  throw new Error(
    "Unrecognized specification: expected an `openapi: 3.x` field",
  );
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

const META_KEYS = [
  "title",
  "description",
  "deprecated",
  "readOnly",
  "writeOnly",
  "example",
  "default",
] as const;

function applyMeta(target: SchemaValue, raw: Record<string, unknown>): void {
  for (const key of META_KEYS) {
    if (raw[key] !== undefined)
      (target as unknown as Record<string, unknown>)[key] = raw[key];
  }
}

/** Converts a raw JSON Schema subtree into the internal SchemaValue tree. */
export function jsonToSchemaValue(
  raw: unknown,
  ctx: ResolveContext,
): SchemaValue {
  if (raw === true || raw === null || raw === undefined)
    return { kind: "object", properties: [] };
  if (raw === false)
    return { kind: "not", value: { kind: "object", properties: [] } };
  if (typeof raw !== "object") return { kind: "string" };
  if (Array.isArray(raw)) {
    return {
      kind: "anyOf",
      options: raw.map((entry) => jsonToSchemaValue(entry, ctx)),
    };
  }

  const node = raw as Record<string, unknown>;

  if (typeof node.$ref === "string") {
    const pointer = node.$ref;
    const meta: Partial<SchemaMeta> = {};
    for (const key of META_KEYS) {
      if (node[key] !== undefined)
        (meta as Record<string, unknown>)[key] = node[key];
    }
    const schemaMatch = /^#\/components\/schemas\/(.+)$/.exec(pointer);
    const paramMatch = /^#\/components\/parameters\/(.+)$/.exec(pointer);
    const decode = (token: string) =>
      token.replace(/~1/g, "/").replace(/~0/g, "~");
    if (schemaMatch) {
      const targetId = ctx.schemaIds[decode(schemaMatch[1])];
      if (targetId) return { kind: "ref", targetId, ...meta };
    } else if (paramMatch) {
      const targetId = ctx.parameterIds[decode(paramMatch[1])];
      if (targetId) return { kind: "ref", targetId, ...meta };
    }
    ctx.warnings.push(
      `${ctx.fileName}: unresolved reference "${pointer}" preserved verbatim`,
    );
    return { kind: "ref", targetId: "", unresolvedPointer: pointer, ...meta };
  }

  const base = buildBaseValue(node, ctx);

  if (node.nullable === true && base.kind !== "oneOf" && base.kind !== "null") {
    ctx.warnings.push(
      `${ctx.fileName}: \`nullable: true\` converted to a union with null`,
    );
    return { kind: "oneOf", options: [base, { kind: "null" }] };
  }
  return base;
}

interface SchemaMeta {
  title?: string;
  description?: string;
  deprecated?: boolean;
  readOnly?: boolean;
  writeOnly?: boolean;
  example?: unknown;
  default?: unknown;
}

function buildBaseValue(
  node: Record<string, unknown>,
  ctx: ResolveContext,
): SchemaValue {
  const types = Array.isArray(node.type)
    ? node.type
    : typeof node.type === "string"
      ? [node.type]
      : [];

  if (Array.isArray(node.enum)) {
    const value: SchemaValue = {
      kind: "enum",
      values: node.enum.filter(
        (v): v is string | number | boolean | null =>
          v === null || ["string", "number", "boolean"].includes(typeof v),
      ),
    };
    applyMeta(value, node);
    return value;
  }
  if (types.length > 1) {
    const nonNull = types.filter((t) => t !== "null");
    const options = nonNull.map((t) =>
      buildBaseValue({ ...node, type: t }, ctx),
    );
    if (types.includes("null")) options.push({ kind: "null" });
    const value: SchemaValue = { kind: "anyOf", options };
    applyMeta(value, node);
    return value;
  }

  let value: SchemaValue;
  switch (types[0]) {
    case "string": {
      const constraints = pickConstraints<StringConstraints>(node, [
        "format",
        "minLength",
        "maxLength",
        "pattern",
      ]);
      value = constraints
        ? { kind: "string", constraints }
        : { kind: "string" };
      break;
    }
    case "number":
    case "integer": {
      const constraints = pickConstraints<NumberConstraints>(node, [
        "format",
        "minimum",
        "maximum",
        "exclusiveMinimum",
        "exclusiveMaximum",
        "multipleOf",
      ]);
      value = constraints
        ? { kind: "number", integer: types[0] === "integer", constraints }
        : { kind: "number", integer: types[0] === "integer" };
      break;
    }
    case "boolean":
      value = { kind: "boolean" };
      break;
    case "null":
      value = { kind: "null" };
      break;
    case "array": {
      const constraints = pickConstraints<ArrayConstraints>(node, [
        "minItems",
        "maxItems",
        "uniqueItems",
      ]);
      const items =
        node.items !== undefined
          ? jsonToSchemaValue(node.items, ctx)
          : undefined;
      value = {
        kind: "array",
        ...(items ? { items } : {}),
        ...(constraints ? { constraints } : {}),
      };
      break;
    }
    case "object":
      value = objectFromNode(node, ctx);
      break;
    default: {
      if (node.oneOf || node.anyOf || node.allOf || node.not) {
        value = compositionFromNode(node, ctx);
        break;
      }
      if (node.properties || node.additionalProperties !== undefined) {
        value = objectFromNode(node, ctx);
        break;
      }
      value = { kind: "object", properties: [] };
    }
  }
  applyMeta(value, node);
  return value;
}

function pickConstraints<T extends object>(
  node: Record<string, unknown>,
  keys: readonly string[],
): T | undefined {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    if (node[key] !== undefined) out[key] = node[key];
  }
  return Object.keys(out).length > 0 ? (out as T) : undefined;
}

function objectFromNode(
  node: Record<string, unknown>,
  ctx: ResolveContext,
): SchemaValue {
  const properties: ObjectProperty[] = [];
  const rawProperties = asObject(node.properties);
  const requiredList = Array.isArray(node.required)
    ? node.required.filter((r): r is string => typeof r === "string")
    : [];
  for (const [name, rawValue] of Object.entries(rawProperties)) {
    properties.push({
      id: newId("prop_"),
      name,
      required: requiredList.includes(name),
      value: jsonToSchemaValue(rawValue, ctx),
    });
  }
  const additionalRaw = node.additionalProperties;
  const additional =
    additionalRaw === undefined
      ? undefined
      : typeof additionalRaw === "boolean"
        ? additionalRaw
        : jsonToSchemaValue(additionalRaw, ctx);
  const constraints = pickConstraints<ObjectConstraints>(node, [
    "minProperties",
    "maxProperties",
  ]);
  return {
    kind: "object",
    properties,
    ...(additional !== undefined ? { additionalProperties: additional } : {}),
    ...(constraints ? { constraints } : {}),
  };
}

function compositionFromNode(
  node: Record<string, unknown>,
  ctx: ResolveContext,
): SchemaValue {
  if (node.not !== undefined && !node.oneOf && !node.anyOf && !node.allOf) {
    const value: SchemaValue = {
      kind: "not",
      value: jsonToSchemaValue(node.not, ctx),
    };
    applyMeta(value, node);
    return value;
  }
  for (const op of ["oneOf", "anyOf", "allOf"] as const) {
    const rawOptions = node[op];
    if (!Array.isArray(rawOptions)) continue;
    const discriminator = asObject(node.discriminator);
    const value: SchemaValue = {
      kind: op,
      options: rawOptions.map((entry) => jsonToSchemaValue(entry, ctx)),
      ...(typeof discriminator.propertyName === "string"
        ? {
            discriminator: {
              propertyName: discriminator.propertyName,
              ...(discriminator.mapping &&
              typeof discriminator.mapping === "object"
                ? {
                    mapping: {
                      ...(discriminator.mapping as Record<string, string>),
                    },
                  }
                : {}),
            },
          }
        : {}),
    };
    applyMeta(value, node);
    return value;
  }
  return { kind: "object", properties: [] };
}

function parameterFromRaw(
  id: EntityId,
  documentId: EntityId,
  name: string,
  raw: unknown,
  ctx: ResolveContext,
): ParameterEntity {
  const node = asObject(raw);
  const location = ["query", "header", "path", "cookie"].includes(
    node.in as string,
  )
    ? (node.in as ParameterEntity["in"])
    : "query";
  return {
    kind: "parameter",
    id,
    documentId,
    name,
    in: location,
    required: location === "path" ? true : node.required === true,
    ...(typeof node.description === "string"
      ? { description: node.description }
      : {}),
    value: jsonToSchemaValue(node.schema, ctx),
  };
}

function operationFromRaw(
  id: EntityId,
  pathId: EntityId,
  method: OperationEntity["method"],
  node: Record<string, unknown>,
  parameters: Record<EntityId, ParameterEntity>,
  documentId: EntityId,
  ctx: ResolveContext,
): OperationEntity {
  const parameterIds: EntityId[] = [];
  const rawParameters = Array.isArray(node.parameters) ? node.parameters : [];
  for (const rawParameter of rawParameters) {
    const ref = asObject(rawParameter).$ref;
    if (typeof ref === "string") {
      const match = /^#\/components\/parameters\/(.+)$/.exec(ref);
      const targetId = match
        ? ctx.parameterIds[match[1].replace(/~1/g, "/").replace(/~0/g, "~")]
        : undefined;
      if (targetId) {
        parameterIds.push(targetId);
        continue;
      }
      ctx.warnings.push(
        `${ctx.fileName}: operation ${method} references unknown parameter "${ref}" — skipped`,
      );
      continue;
    }
    const inlineName =
      typeof asObject(rawParameter).name === "string"
        ? (asObject(rawParameter).name as string)
        : "param";
    const paramId = newId("prm_");
    parameters[paramId] = parameterFromRaw(
      paramId,
      documentId,
      inlineName,
      rawParameter,
      ctx,
    );
    parameterIds.push(paramId);
  }

  let requestBody: OperationEntity["requestBody"];
  if (node.requestBody !== undefined) {
    const bodyNode = asObject(node.requestBody);
    requestBody = {
      content: contentMapFromRaw(asObject(bodyNode.content), ctx),
      ...(typeof bodyNode.description === "string"
        ? { description: bodyNode.description }
        : {}),
      required: bodyNode.required === true,
    };
  }

  const responses: ResponseEntry[] = [];
  const rawResponses = asObject(node.responses);
  const statusOrder = [...Object.keys(rawResponses)].sort((a, b) =>
    a.localeCompare(b),
  );
  for (const status of statusOrder) {
    const responseNode = asObject(rawResponses[status]);
    responses.push({
      id: newId("res_"),
      status,
      ...(typeof responseNode.description === "string"
        ? { description: responseNode.description }
        : {}),
      content: contentMapFromRaw(asObject(responseNode.content), ctx),
    });
  }

  return {
    kind: "operation",
    id,
    pathId,
    method,
    tags: Array.isArray(node.tags)
      ? node.tags.filter((t): t is string => typeof t === "string")
      : [],
    ...(typeof node.operationId === "string"
      ? { operationId: node.operationId }
      : {}),
    ...(typeof node.summary === "string" ? { summary: node.summary } : {}),
    ...(typeof node.description === "string"
      ? { description: node.description }
      : {}),
    deprecated: node.deprecated === true,
    parameterIds,
    ...(requestBody ? { requestBody } : {}),
    responses,
  };
}

function contentMapFromRaw(
  rawContent: Record<string, unknown>,
  ctx: ResolveContext,
): Record<string, { value: SchemaValue }> {
  const content: Record<string, { value: SchemaValue }> = {};
  for (const [mimeType, media] of Object.entries(rawContent)) {
    content[mimeType] = {
      value: jsonToSchemaValue(asObject(media).schema, ctx),
    };
  }
  return content;
}

/**
 * Converts a parsed OpenAPI 3.x document into entities merged onto `content`.
 * Pure: returns a fresh ContentState, never mutates the input.
 */
export function importSpecDocument(
  content: ContentState,
  fileName: string,
  data: unknown,
): { content: ContentState; documentId: EntityId; summary: ImportSummary } {
  const root = asObject(data);
  const version = detectVersion(root);
  const warnings: string[] = [];
  const ctx: ResolveContext = {
    schemaIds: {},
    parameterIds: {},
    warnings,
    fileName,
  };

  const info = asObject(root.info);
  const docId = newId("doc_");
  const document: DocumentEntity = {
    kind: "document",
    id: docId,
    name: fileName,
    openApiVersion: version,
    info: {
      title: typeof info.title === "string" ? info.title : fileName,
      version: typeof info.version === "string" ? info.version : "1.0.0",
      ...(typeof info.description === "string"
        ? { description: info.description }
        : {}),
    },
    servers: Array.isArray(root.servers)
      ? root.servers
          .map((server) => {
            const entry = asObject(server);
            return {
              url: typeof entry.url === "string" ? entry.url : "",
              ...(typeof entry.description === "string"
                ? { description: entry.description }
                : {}),
            };
          })
          .filter((server) => server.url !== "")
      : [],
    securitySchemes: {
      ...(asObject(
        asObject(root.components).securitySchemes,
      ) as DocumentEntity["securitySchemes"]),
    },
    security: Array.isArray(root.security)
      ? [...(root.security as DocumentEntity["security"])]
      : [],
  };

  // Pass 1 — register component names so refs resolve regardless of order
  const rawSchemas = asObject(asObject(root.components).schemas);
  const rawParameters = asObject(asObject(root.components).parameters);
  for (const name of Object.keys(rawSchemas))
    ctx.schemaIds[name] = newId("cmp_");
  for (const name of Object.keys(rawParameters))
    ctx.parameterIds[name] = newId("prm_");

  // Pass 2 — convert values
  const components: Record<EntityId, ComponentEntity> = {
    ...content.components,
  };
  for (const [name, id] of Object.entries(ctx.schemaIds)) {
    const rawValue = rawSchemas[name];
    const description = asObject(rawValue).description;
    components[id] = {
      kind: "component",
      id,
      documentId: docId,
      name,
      ...(typeof description === "string" ? { description } : {}),
      value: jsonToSchemaValue(rawValue, ctx),
    };
  }
  const parameters: Record<EntityId, ParameterEntity> = {
    ...content.parameters,
  };
  for (const [name, id] of Object.entries(ctx.parameterIds)) {
    parameters[id] = parameterFromRaw(
      id,
      docId,
      name,
      rawParameters[name],
      ctx,
    );
  }

  const paths: Record<EntityId, PathEntity> = { ...content.paths };
  const operations: Record<EntityId, OperationEntity> = {
    ...content.operations,
  };
  const rawPaths = asObject(root.paths);
  let pathCount = 0;
  let operationCount = 0;
  for (const [pathString, rawItem] of Object.entries(rawPaths)) {
    const item = asObject(rawItem);
    const pathId = newId("path_");
    const operationIds: OperationEntity extends never
      ? never
      : Partial<Record<OperationEntity["method"], EntityId>> = {};
    for (const method of [
      "get",
      "post",
      "put",
      "patch",
      "delete",
      "head",
      "options",
      "trace",
    ] as const) {
      const rawOp = item[method];
      if (rawOp === undefined) continue;
      const operation = operationFromRaw(
        newId("op_"),
        pathId,
        method,
        asObject(rawOp),
        parameters,
        docId,
        ctx,
      );
      operations[operation.id] = operation;
      operationIds[method] = operation.id;
      operationCount += 1;
    }
    paths[pathId] = {
      kind: "path",
      id: pathId,
      documentId: docId,
      path: pathString,
      ...(typeof item.summary === "string" ? { summary: item.summary } : {}),
      ...(typeof item.description === "string"
        ? { description: item.description }
        : {}),
      operationIds,
    };
    pathCount += 1;
  }

  const nextContent: ContentState = {
    documents: { ...content.documents, [docId]: document },
    components,
    paths,
    operations,
    parameters,
  };
  return {
    content: nextContent,
    documentId: docId,
    summary: {
      documentId: docId,
      components: Object.keys(ctx.schemaIds).length,
      paths: pathCount,
      operations: operationCount,
      warnings,
    },
  };
}
