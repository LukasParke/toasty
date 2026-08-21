/** Toasty core data model — ref-first, normalized entities. See local://toasty-model.md contract. */

export type EntityId = string;
export type PropertyId = string;
export type ResponseId = string;
export type OpenApiVersion = "3.1.0" | "3.0.3" | "2.0";
export type HttpMethod =
  | "get"
  | "post"
  | "put"
  | "patch"
  | "delete"
  | "head"
  | "options"
  | "trace";

export const HTTP_METHODS: HttpMethod[] = [
  "get",
  "post",
  "put",
  "patch",
  "delete",
  "head",
  "options",
  "trace",
];

/** Parameters live in these locations; `path` parameters are always required by spec. */
export type ParameterLocation = "query" | "header" | "path" | "cookie";

// ---------------------------------------------------------------------------
// SchemaValue — plain immutable tree embedded in entities; refs point at entities
// ---------------------------------------------------------------------------

export interface SchemaMeta {
  title?: string;
  description?: string;
  deprecated?: boolean;
  readOnly?: boolean;
  writeOnly?: boolean;
  example?: unknown;
  default?: unknown;
}

export interface StringConstraints {
  format?: string;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
}

export interface NumberConstraints {
  format?: string; // int32 | int64 | float | double
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  multipleOf?: number;
}

export interface ArrayConstraints {
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
}

export interface ObjectConstraints {
  minProperties?: number;
  maxProperties?: number;
}

/** Reference to a named component/parameter entity. `unresolvedPointer` preserves raw pointers whose target is not in the workspace (e.g. cross-file refs pending resolution). */
export type RefSchemaValue = SchemaMeta & {
  kind: "ref";
  targetId: EntityId;
  unresolvedPointer?: string;
};
export type StringSchemaValue = SchemaMeta & {
  kind: "string";
  constraints?: StringConstraints;
};
export type NumberSchemaValue = SchemaMeta & {
  kind: "number";
  integer?: boolean;
  constraints?: NumberConstraints;
};
export type BooleanSchemaValue = SchemaMeta & { kind: "boolean" };
export type NullSchemaValue = SchemaMeta & { kind: "null" }; // 3.1 only on export
export type EnumSchemaValue = SchemaMeta & {
  kind: "enum";
  values: (string | number | boolean | null)[];
};
export type ArraySchemaValue = SchemaMeta & {
  kind: "array";
  items?: SchemaValue;
  constraints?: ArrayConstraints;
};
export type ObjectProperty = {
  id: PropertyId;
  name: string;
  required: boolean;
  value: SchemaValue;
};
export type ObjectSchemaValue = SchemaMeta & {
  kind: "object";
  properties: ObjectProperty[];
  additionalProperties?: SchemaValue | boolean;
  constraints?: ObjectConstraints;
};
export type CompositionOperator = "oneOf" | "anyOf" | "allOf";
export type CompositionSchemaValue = SchemaMeta & {
  kind: CompositionOperator;
  options: SchemaValue[];
  discriminator?: { propertyName: string; mapping?: Record<string, string> };
};
export type NotSchemaValue = SchemaMeta & { kind: "not"; value: SchemaValue };

export type SchemaValue =
  | RefSchemaValue
  | StringSchemaValue
  | NumberSchemaValue
  | BooleanSchemaValue
  | NullSchemaValue
  | EnumSchemaValue
  | ArraySchemaValue
  | ObjectSchemaValue
  | CompositionSchemaValue
  | NotSchemaValue;

// ---------------------------------------------------------------------------
// Entities — normalized, each owned by exactly one document
// ---------------------------------------------------------------------------

export interface ApiContact {
  name?: string;
  email?: string;
  url?: string;
}

export interface ApiLicense {
  name: string;
  url?: string;
}

export interface ApiInfo {
  title: string;
  version: string;
  description?: string;
  termsOfService?: string;
  contact?: ApiContact;
  license?: ApiLicense;
}

export interface ServerEntry {
  url: string;
  description?: string;
}

export type SecurityScheme =
  | {
      type: "http";
      scheme: string;
      bearerFormat?: string;
      description?: string;
    }
  | {
      type: "apiKey";
      name: string;
      in: ParameterLocation;
      description?: string;
    }
  | {
      type: "oauth2";
      description?: string;
      flows: Record<
        string,
        {
          authorizationUrl?: string;
          tokenUrl?: string;
          refreshUrl?: string;
          scopes?: Record<string, string>;
        }
      >;
    }
  | { type: "openIdConnect"; openIdConnectUrl: string; description?: string };

export type SecurityRequirement = Record<string, string[]>;

export type DocumentEntity = {
  kind: "document";
  id: EntityId;
  name: string; // workspace-relative POSIX path, e.g. 'openapi.yaml' or 'specs/common.yaml'
  openApiVersion: OpenApiVersion;
  info: ApiInfo;
  servers: ServerEntry[];
  securitySchemes: Record<string, SecurityScheme>;
  security: SecurityRequirement[];
};

export type ComponentEntity = {
  kind: "component";
  id: EntityId;
  documentId: EntityId;
  name: string; // unique within its document
  description?: string;
  value: SchemaValue;
};

export type PathEntity = {
  kind: "path";
  id: EntityId;
  documentId: EntityId;
  path: string; // '/pets/{petId}'
  summary?: string;
  description?: string;
  operationIds: Partial<Record<HttpMethod, EntityId>>;
};

export type ContentMediaValue = { value: SchemaValue };

export type ResponseEntry = {
  id: ResponseId;
  status: string; // '200', '4XX', 'default'
  description?: string;
  content: Record<string, ContentMediaValue>; // keyed by mimeType
};

export type RequestBodyValue = {
  description?: string;
  required?: boolean;
  content: Record<string, ContentMediaValue>;
};

export type OperationEntity = {
  kind: "operation";
  id: EntityId;
  pathId: EntityId;
  method: HttpMethod;
  operationId?: string;
  summary?: string;
  description?: string;
  deprecated?: boolean;
  tags: string[];
  parameterIds: EntityId[]; // ordered references into parameters record
  requestBody?: RequestBodyValue;
  responses: ResponseEntry[];
};

export type ParameterEntity = {
  kind: "parameter";
  id: EntityId;
  documentId: EntityId;
  name: string;
  in: ParameterLocation;
  required: boolean;
  description?: string;
  value: SchemaValue;
};

export type SpecEntity =
  | DocumentEntity
  | ComponentEntity
  | PathEntity
  | OperationEntity
  | ParameterEntity;

// ---------------------------------------------------------------------------
// Workspace state
// ---------------------------------------------------------------------------

export interface ContentState {
  documents: Record<EntityId, DocumentEntity>;
  components: Record<EntityId, ComponentEntity>;
  paths: Record<EntityId, PathEntity>;
  operations: Record<EntityId, OperationEntity>;
  parameters: Record<EntityId, ParameterEntity>;
}

export type HistoryEntry = { label: string; snapshot: ContentState };

export type FileFormat = "json" | "yaml";

// ---------------------------------------------------------------------------
// Serialization / validation result shapes
// ---------------------------------------------------------------------------

export type ValidationSeverity = "error" | "warning";

export interface ValidationIssue {
  severity: ValidationSeverity;
  message: string;
  documentId?: EntityId;
  entityId?: EntityId;
  code: string;
}

export interface ImportSummary {
  documentId: EntityId;
  components: number;
  paths: number;
  operations: number;
  warnings: string[];
}
