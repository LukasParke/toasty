import { stringify as stringifyYaml } from "yaml";
import type {
  ContentState,
  EntityId,
  FileFormat,
  OperationEntity,
  SchemaValue,
} from "$lib/model/types";
import { HTTP_METHODS } from "$lib/model/types";
import type {
  StringConstraints,
  NumberConstraints,
  ArrayConstraints,
  ObjectConstraints,
} from "$lib/model/types";

export type SpecObject = Record<string, unknown>;

/** Escapes a name for use inside a JSON Pointer (RFC 6901). */
function escapePointerToken(token: string): string {
  return token.replace(/~/g, "~0").replace(/\//g, "~1");
}

/** POSIX-style relative reference from one workspace file to another ('./' or '../' prefixed). */
export function relativeFileRef(fromFile: string, toFile: string): string {
  const fromDirs = fromFile.split("/").slice(0, -1);
  const toParts = toFile.split("/");
  let common = 0;
  while (
    common < fromDirs.length &&
    common < toParts.length - 1 &&
    fromDirs[common] === toParts[common]
  ) {
    common += 1;
  }
  const ups = fromDirs.length - common;
  const down = toParts.slice(common).join("/");
  if (ups === 0) return `./${down}`;
  return "../".repeat(ups) + down;
}

interface GenCtx {
  state: ContentState;
  fromDocId: EntityId;
  version: string;
}

/** Resolves a ref target to its serialized pointer; preserves unknown pointers verbatim. */
function refPointer(
  ctx: GenCtx,
  targetId: EntityId,
  unresolvedPointer?: string,
): string {
  const component = ctx.state.components[targetId];
  if (component) {
    const pointer = `#/components/schemas/${escapePointerToken(component.name)}`;
    if (component.documentId === ctx.fromDocId) return pointer;
    const fromDoc = ctx.state.documents[ctx.fromDocId];
    const toDoc = ctx.state.documents[component.documentId];
    if (fromDoc && toDoc)
      return `${relativeFileRef(fromDoc.name, toDoc.name)}${pointer}`;
    return pointer;
  }
  const parameter = ctx.state.parameters[targetId];
  if (parameter) {
    const pointer = `#/components/parameters/${escapePointerToken(parameter.name)}`;
    if (parameter.documentId === ctx.fromDocId) return pointer;
    const fromDoc = ctx.state.documents[ctx.fromDocId];
    const toDoc = ctx.state.documents[parameter.documentId];
    if (fromDoc && toDoc)
      return `${relativeFileRef(fromDoc.name, toDoc.name)}${pointer}`;
    return pointer;
  }
  return unresolvedPointer ?? "#/components/schemas/UNKNOWN";
}

function applyMeta(target: SpecObject, value: SchemaValue): void {
  if (value.title !== undefined) target.title = value.title;
  if (value.description !== undefined) target.description = value.description;
  if (value.deprecated) target.deprecated = true;
  if (value.readOnly) target.readOnly = true;
  if (value.writeOnly) target.writeOnly = true;
  if (value.example !== undefined) target.example = value.example;
  if (value.default !== undefined) target.default = value.default;
}

function isNullValue(value: SchemaValue): boolean {
  return value.kind === "null";
}

/** Emits a 3.0-friendly nullable union: oneOf [T, null] collapses to T + nullable:true. */
function collapseNullable(
  options: SchemaValue[],
  ctx: GenCtx,
): { base: SchemaValue; nullable: boolean } | null {
  if (options.length !== 2 || !options.some(isNullValue)) return null;
  const base = options.find((option) => !isNullValue(option));
  if (!base || base.kind === "ref") return null;
  return { base, nullable: true };
}

export function schemaToOpenApi(value: SchemaValue, ctx: GenCtx): SpecObject {
  const out: SpecObject = {};
  applyMeta(out, value);
  switch (value.kind) {
    case "ref":
      out.$ref = refPointer(ctx, value.targetId, value.unresolvedPointer);
      break;
    case "string": {
      out.type = "string";
      applyStringConstraints(out, value.constraints);
      break;
    }
    case "number": {
      out.type = value.integer ? "integer" : "number";
      applyNumberConstraints(out, value.constraints);
      break;
    }
    case "boolean":
      out.type = "boolean";
      break;
    case "null":
      if (ctx.version === "3.1.0") out.type = "null";
      break;
    case "enum": {
      applyEnum(out, value.values, ctx);
      break;
    }
    case "array": {
      out.type = "array";
      if (value.items) out.items = schemaToOpenApi(value.items, ctx);
      applyArrayConstraints(out, value.constraints);
      break;
    }
    case "object": {
      out.type = "object";
      if (value.properties.length > 0) {
        const properties: SpecObject = {};
        const required: string[] = [];
        for (const property of value.properties) {
          properties[property.name] = schemaToOpenApi(property.value, ctx);
          if (property.required) required.push(property.name);
        }
        out.properties = properties;
        if (required.length > 0) out.required = required;
      }
      if (value.additionalProperties !== undefined) {
        out.additionalProperties =
          typeof value.additionalProperties === "boolean"
            ? value.additionalProperties
            : schemaToOpenApi(value.additionalProperties, ctx);
      }
      applyObjectConstraints(out, value.constraints);
      break;
    }
    case "oneOf":
    case "anyOf":
    case "allOf": {
      if (ctx.version === "3.0.3" && value.kind === "oneOf") {
        const collapsed = collapseNullable(value.options, ctx);
        if (collapsed) {
          const emitted = schemaToOpenApi(collapsed.base, ctx);
          emitted.nullable = true;
          Object.assign(out, emitted);
          if (value.discriminator) out.discriminator = value.discriminator;
          break;
        }
      }
      out[value.kind] = value.options.map((option) =>
        schemaToOpenApi(option, ctx),
      );
      if (value.discriminator) out.discriminator = value.discriminator;
      break;
    }
    case "not":
      out.not = schemaToOpenApi(value.value, ctx);
      break;
  }
  return out;
}

function applyStringConstraints(
  out: SpecObject,
  constraints?: StringConstraints,
): void {
  if (!constraints) return;
  if (constraints.format) out.format = constraints.format;
  if (constraints.minLength !== undefined)
    out.minLength = constraints.minLength;
  if (constraints.maxLength !== undefined)
    out.maxLength = constraints.maxLength;
  if (constraints.pattern) out.pattern = constraints.pattern;
}

function applyNumberConstraints(
  out: SpecObject,
  constraints?: NumberConstraints,
): void {
  if (!constraints) return;
  if (constraints.minimum !== undefined) out.minimum = constraints.minimum;
  if (constraints.maximum !== undefined) out.maximum = constraints.maximum;
  if (constraints.exclusiveMinimum !== undefined)
    out.exclusiveMinimum = constraints.exclusiveMinimum;
  if (constraints.exclusiveMaximum !== undefined)
    out.exclusiveMaximum = constraints.exclusiveMaximum;
  if (constraints.multipleOf !== undefined)
    out.multipleOf = constraints.multipleOf;
}

function applyArrayConstraints(
  out: SpecObject,
  constraints?: ArrayConstraints,
): void {
  if (!constraints) return;
  if (constraints.minItems !== undefined) out.minItems = constraints.minItems;
  if (constraints.maxItems !== undefined) out.maxItems = constraints.maxItems;
  if (constraints.uniqueItems) out.uniqueItems = true;
}

function applyObjectConstraints(
  out: SpecObject,
  constraints?: ObjectConstraints,
): void {
  if (!constraints) return;
  if (constraints.minProperties !== undefined)
    out.minProperties = constraints.minProperties;
  if (constraints.maxProperties !== undefined)
    out.maxProperties = constraints.maxProperties;
}

function applyEnum(
  out: SpecObject,
  values: (string | number | boolean | null)[],
  ctx: GenCtx,
): void {
  out.enum = [...values];
  const nonNull = values.filter((v) => v !== null);
  if (nonNull.length > 0 && nonNull.every((v) => typeof v === "string"))
    out.type = "string";
  else if (nonNull.length > 0 && nonNull.every((v) => typeof v === "number"))
    out.type = "number";
  else if (nonNull.length > 0 && nonNull.every((v) => typeof v === "boolean"))
    out.type = "boolean";
  void ctx;
}

function mediaTypeMapToOpenApi(
  content: Record<string, { value: SchemaValue }>,
  ctx: GenCtx,
): SpecObject {
  const out: SpecObject = {};
  for (const [mimeType, media] of Object.entries(content)) {
    out[mimeType] = { schema: schemaToOpenApi(media.value, ctx) };
  }
  return out;
}

function parameterToOpenApi(ctx: GenCtx, parameterId: EntityId): SpecObject {
  const parameter = ctx.state.parameters[parameterId];
  if (!parameter) return { $ref: "#/components/parameters/UNKNOWN" };
  const pointer = refPointer(ctx, parameterId, undefined);
  if (ctx.version === "2.0") {
    // same-file pointers remap to the legacy top-level section; cross-file keep relative form
    if (pointer.startsWith("#/")) {
      return { $ref: pointer.replace("#/components/parameters/", "#/parameters/") };
    }
  }
  return { $ref: pointer };
}

function operationToOpenApi(
  ctx: GenCtx,
  operation: OperationEntity,
): SpecObject {
  const out: SpecObject = {};
  if (operation.tags.length > 0) out.tags = [...operation.tags];
  if (operation.summary) out.summary = operation.summary;
  if (operation.description) out.description = operation.description;
  if (operation.operationId) out.operationId = operation.operationId;
  if (operation.deprecated) out.deprecated = true;
  if (operation.parameterIds.length > 0)
    out.parameters = operation.parameterIds.map((id) =>
      parameterToOpenApi(ctx, id),
    );

  const isV2 = ctx.version === "2.0";
  if (operation.requestBody && !isV2) {
    out.requestBody = {
      ...(operation.requestBody.description
        ? { description: operation.requestBody.description }
        : {}),
      required: operation.requestBody.required ?? false,
      content: mediaTypeMapToOpenApi(operation.requestBody.content, ctx),
    };
  }
  if (operation.requestBody && isV2) {
    const jsonEntry =
      Object.entries(operation.requestBody.content).find(([mime]) =>
        mime.includes("json"),
      ) ?? Object.entries(operation.requestBody.content)[0];
    if (jsonEntry) {
      const bodyParam: SpecObject = {
        name: "body",
        in: "body",
        required: operation.requestBody.required ?? false,
        schema: schemaToOpenApi(jsonEntry[1].value, ctx),
      };
      if (operation.requestBody.description)
        bodyParam.description = operation.requestBody.description;
      if (!out.parameters) out.parameters = [];
      (out.parameters as SpecObject[]).push(bodyParam);
    }
  }

  const responses: SpecObject = {};
  for (const response of operation.responses) {
    const entry: SpecObject = {};
    if (response.description) entry.description = response.description;
    if (isV2) {
      const jsonEntry = Object.entries(response.content).find(([mime]) =>
        mime.includes("json"),
      );
      if (jsonEntry) entry.schema = schemaToOpenApi(jsonEntry[1].value, ctx);
    } else if (Object.keys(response.content).length > 0) {
      entry.content = mediaTypeMapToOpenApi(response.content, ctx);
    }
    responses[response.status] = entry;
  }
  out.responses = responses;
  return out;
}

function serverToV2Location(url: string): { host?: string; basePath?: string } {
  try {
    const parsed = new URL(url);
    return {
      host: parsed.host,
      basePath: parsed.pathname === "/" ? undefined : parsed.pathname,
    };
  } catch {
    return {};
  }
}

/** Serializes one document (and its owned entities) into a standard OpenAPI/Swagger object. */
export function generateSpec(state: ContentState, docId: EntityId): SpecObject {
  const doc = state.documents[docId];
  if (!doc) throw new Error(`Unknown document: ${docId}`);
  const ctx: GenCtx = { state, fromDocId: docId, version: doc.openApiVersion };
  const isV2 = doc.openApiVersion === "2.0";

  const spec: SpecObject = isV2
    ? { swagger: "2.0" }
    : { openapi: doc.openApiVersion };

  const info: SpecObject = { title: doc.info.title, version: doc.info.version };
  if (doc.info.description) info.description = doc.info.description;
  if (doc.info.termsOfService) info.termsOfService = doc.info.termsOfService;
  if (doc.info.contact) info.contact = doc.info.contact;
  if (doc.info.license) info.license = doc.info.license;
  spec.info = info;

  if (!isV2) {
    if (doc.servers.length > 0) {
      spec.servers = doc.servers.map((server) =>
        server.description
          ? { url: server.url, description: server.description }
          : { url: server.url },
      );
    }
  } else {
    const location = doc.servers[0]
      ? serverToV2Location(doc.servers[0].url)
      : {};
    if (location.host) spec.host = location.host;
    if (location.basePath) spec.basePath = location.basePath;
  }

  const docPaths = Object.values(state.paths)
    .filter((path) => path.documentId === docId)
    .sort((a, b) => a.path.localeCompare(b.path));
  if (docPaths.length > 0) {
    const paths: SpecObject = {};
    for (const pathEntity of docPaths) {
      const item: SpecObject = {};
      if (pathEntity.summary) item.summary = pathEntity.summary;
      if (pathEntity.description) item.description = pathEntity.description;
      const methods = HTTP_METHODS.filter(
        (method) => pathEntity.operationIds[method],
      );
      for (const method of methods) {
        const operation = state.operations[pathEntity.operationIds[method]!];
        item[method] = operationToOpenApi(ctx, operation);
      }
      paths[pathEntity.path] = item;
    }
    spec.paths = paths;
  }

  const docComponents = Object.values(state.components)
    .filter((component) => component.documentId === docId)
    .sort((a, b) => a.name.localeCompare(b.name));
  const docParameters = Object.values(state.parameters)
    .filter((parameter) => parameter.documentId === docId)
    .sort((a, b) => a.name.localeCompare(b.name));

  if (isV2) {
    if (docComponents.length > 0) {
      const definitions: SpecObject = {};
      for (const component of docComponents)
        definitions[component.name] = schemaToOpenApi(component.value, ctx);
      spec.definitions = definitions;
    }
    if (docParameters.length > 0) {
      const parametersSection: SpecObject = {};
      for (const parameter of docParameters) {
        const entry: SpecObject = {
          name: parameter.name,
          in: parameter.in,
          required: parameter.in === "path" ? true : parameter.required,
        };
        if (parameter.description) entry.description = parameter.description;
        if (parameter.in === "path" || parameter.in === "query") {
          const type = parameterTypeV2(parameter.value);
          if (type) entry.type = type;
          const items = parameterTypeV2Items(parameter.value, ctx);
          if (items) entry.items = items;
          const constraints = (parameter.value as { constraints?: Record<string, unknown> }).constraints;
          for (const key of ["format", "minimum", "maximum", "maxLength", "minLength", "pattern"]) {
            const constraintValue = constraints?.[key];
            if (constraintValue !== undefined) entry[key] = constraintValue;
          }
          if (parameter.value.kind === "enum") entry.enum = [...parameter.value.values];
        } else {
          entry.schema = schemaToOpenApi(parameter.value, ctx);
        }
        parametersSection[parameter.name] = entry;
      }
      spec.parameters = parametersSection;
    }
    if (Object.keys(doc.securitySchemes).length > 0)
      spec.securityDefinitions = doc.securitySchemes;
  } else {
    if (
      docComponents.length > 0 ||
      docParameters.length > 0 ||
      Object.keys(doc.securitySchemes).length > 0
    ) {
      const components: SpecObject = {};
      if (docComponents.length > 0) {
        const schemas: SpecObject = {};
        for (const component of docComponents)
          schemas[component.name] = schemaToOpenApi(component.value, ctx);
        components.schemas = schemas;
      }
      if (docParameters.length > 0) {
        const parameters: SpecObject = {};
        for (const parameter of docParameters) {
          parameters[parameter.name] = {
            name: parameter.name,
            in: parameter.in,
            required: parameter.in === "path" ? true : parameter.required,
            ...(parameter.description
              ? { description: parameter.description }
              : {}),
            schema: schemaToOpenApi(parameter.value, ctx),
          };
        }
        components.parameters = parameters;
      }
      if (Object.keys(doc.securitySchemes).length > 0)
        components.securitySchemes = { ...doc.securitySchemes };
      spec.components = components;
    }
  }
  if (doc.security.length > 0)
    spec.security = doc.security.map((requirement) => ({ ...requirement }));

  return spec;
}
function parameterTypeV2(value: SchemaValue): string | undefined {
  if (value.kind === "string") return "string";
  if (value.kind === "number") return value.integer ? "integer" : "number";
  if (value.kind === "boolean") return "boolean";
  if (value.kind === "array") return "array";
  if (value.kind === "enum") {
    const nonNull = value.values.filter((v) => v !== null);
    if (nonNull.length > 0 && nonNull.every((v) => typeof v === "string"))
      return "string";
    if (nonNull.length > 0 && nonNull.every((v) => typeof v === "number"))
      return "number";
  }
  return undefined;
}

/** Swagger 2.0 query/path parameters with type 'array' require inline items. */
function parameterTypeV2Items(
  value: SchemaValue,
  ctx: GenCtx,
): SpecObject | undefined {
  if (value.kind !== "array" || !value.items) return undefined;
  return schemaToOpenApi(value.items, ctx);
}

export function serializeSpec(spec: SpecObject, format: FileFormat): string {
  if (format === "json") return `${JSON.stringify(spec, null, 2)}\n`;
  return stringifyYaml(spec, { indent: 2, lineWidth: 100 });
}

export function specFileName(documentName: string, format: FileFormat): string {
  if (!/\.(yaml|yml|json)$/i.test(documentName)) {
    return `${documentName}.${format}`;
  }
  return documentName.replace(
    /\.(yaml|yml|json)$/i,
    format === "json" ? ".json" : ".yaml",
  );
}

/** Generates a standalone fragment (schema/parameter/operation view) for the preview pane. */
export function generateEntityFragment(
  state: ContentState,
  entityId: EntityId,
): SpecObject | null {
  const component = state.components[entityId];
  if (component) {
    return schemaToOpenApi(component.value, {
      state,
      fromDocId: component.documentId,
      version: state.documents[component.documentId]?.openApiVersion ?? "3.1.0",
    });
  }
  const parameter = state.parameters[entityId];
  if (parameter) {
    return schemaToOpenApi(parameter.value, {
      state,
      fromDocId: parameter.documentId,
      version: state.documents[parameter.documentId]?.openApiVersion ?? "3.1.0",
    });
  }
  const operation = state.operations[entityId];
  if (operation) {
    return operationToOpenApi(
      {
        state,
        fromDocId: state.paths[operation.pathId]?.documentId ?? "",
        version:
          state.documents[state.paths[operation.pathId]?.documentId ?? ""]
            ?.openApiVersion ?? "3.1.0",
      },
      operation,
    );
  }
  return null;
}
