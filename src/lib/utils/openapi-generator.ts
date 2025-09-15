import type { SchemaItem, APIEndpoint, SchemaState } from "$lib/stores/schema"
import { getVersionConfig } from "./openapi-versions"

export interface OpenAPISpec {
  openapi?: string
  swagger?: string
  info: {
    title: string
    version: string
    description?: string
  }
  servers?: Array<{
    url: string
    description?: string
  }>
  paths: Record<string, any>
  components?: {
    schemas?: Record<string, any>
    parameters?: Record<string, any>
    responses?: Record<string, any>
    securitySchemes?: Record<string, any>
  }
  webhooks?: Record<string, any>
}

export function generateOpenAPISpec(state: SchemaState): OpenAPISpec {
  const versionConfig = getVersionConfig(state.openApiVersion)

  const spec: OpenAPISpec = {
    info: {
      title: state.info.title,
      version: state.info.version,
      description: state.info.description,
    },
    paths: {},
  }

  // Set version field based on OpenAPI version
  if (state.openApiVersion === "2.0") {
    spec.swagger = "2.0"
  } else {
    spec.openapi = state.openApiVersion
  }

  // Servers
  if (state.openApiVersion !== "2.0") {
    if (state.servers && state.servers.length > 0) {
      spec.servers = state.servers.map((s) => ({ url: s.url, description: s.description }))
    }
  }

  // Initialize components
  if (state.openApiVersion !== "2.0") {
    spec.components = {
      schemas: {},
      parameters: {},
      responses: {},
      securitySchemes: { ...state.securitySchemes },
    }
  }

  // Convert schema items to OpenAPI schema definitions
  state.schemas.forEach((schema) => {
    const schemaDefinition = convertSchemaToOpenAPI(schema, state.openApiVersion)
    if (state.openApiVersion === "2.0") {
      // Swagger 2.0 uses definitions instead of components/schemas
      if (!spec.definitions) spec.definitions = {}
      spec.definitions[schema.name] = schemaDefinition
    } else {
      spec.components!.schemas![schema.name] = schemaDefinition
    }
  })

  // Convert endpoints to paths
  state.endpoints.forEach((endpoint) => {
    const pathItem = convertEndpointToPath(endpoint, state.openApiVersion)
    if (!spec.paths[endpoint.path]) {
      spec.paths[endpoint.path] = {}
    }
    spec.paths[endpoint.path][endpoint.method.toLowerCase()] = pathItem
  })

  // Top-level security requirements (OpenAPI 3.x)
  if (state.openApiVersion !== "2.0" && state.security && state.security.length > 0) {
    ;(spec as any).security = state.security
  }

  // Add webhooks for OpenAPI 3.1.0
  if (state.openApiVersion === "3.1.0" && versionConfig.features.webhooks) {
    spec.webhooks = {}
  }

  return spec
}

function convertSchemaToOpenAPI(schema: SchemaItem, version: string): any {
  const openApiSchema: any = {
    type: schema.type === "null" ? undefined : schema.type,
  }

  // Handle null type for OpenAPI 3.1.0
  if (schema.type === "null" && version === "3.1.0") {
    openApiSchema.type = "null"
  }

  if (schema.description) {
    openApiSchema.description = schema.description
  }

  if (schema.format) {
    openApiSchema.format = schema.format
  }

  // Add properties from the properties object
  if (schema.properties) {
    const props = schema.properties

    if (props.nullable && version !== "2.0") {
      if (version === "3.1.0") {
        openApiSchema.type = [openApiSchema.type, "null"]
      } else {
        openApiSchema.nullable = true
      }
    }

    if (props.readOnly) openApiSchema.readOnly = props.readOnly
    if (props.writeOnly) openApiSchema.writeOnly = props.writeOnly
    if (props.deprecated) openApiSchema.deprecated = props.deprecated
    if (props.example !== undefined) openApiSchema.example = props.example
    if (props.default !== undefined) openApiSchema.default = props.default

    // String constraints
    if (props.minLength !== undefined) openApiSchema.minLength = props.minLength
    if (props.maxLength !== undefined) openApiSchema.maxLength = props.maxLength
    if (props.pattern) openApiSchema.pattern = props.pattern

    // Numeric constraints
    if (props.minimum !== undefined) openApiSchema.minimum = props.minimum
    if (props.maximum !== undefined) openApiSchema.maximum = props.maximum
    if (props.exclusiveMinimum !== undefined) openApiSchema.exclusiveMinimum = props.exclusiveMinimum
    if (props.exclusiveMaximum !== undefined) openApiSchema.exclusiveMaximum = props.exclusiveMaximum
    if (props.multipleOf !== undefined) openApiSchema.multipleOf = props.multipleOf

    // Array constraints
    if (props.minItems !== undefined) openApiSchema.minItems = props.minItems
    if (props.maxItems !== undefined) openApiSchema.maxItems = props.maxItems
    if (props.uniqueItems !== undefined) openApiSchema.uniqueItems = props.uniqueItems

    // Object constraints
    if (props.minProperties !== undefined) openApiSchema.minProperties = props.minProperties
    if (props.maxProperties !== undefined) openApiSchema.maxProperties = props.maxProperties
    if (props.additionalProperties !== undefined) openApiSchema.additionalProperties = props.additionalProperties

    // Enum values
    if (props.enum && props.enum.length > 0) {
      openApiSchema.enum = props.enum
    }

    // Composition keywords
    if (props.oneOf) openApiSchema.oneOf = props.oneOf.map((s) => convertSchemaToOpenAPI(s, version))
    if (props.anyOf) openApiSchema.anyOf = props.anyOf.map((s) => convertSchemaToOpenAPI(s, version))
    if (props.allOf) openApiSchema.allOf = props.allOf.map((s) => convertSchemaToOpenAPI(s, version))
    if (props.not) openApiSchema.not = convertSchemaToOpenAPI(props.not, version)

    // Discriminator
    if (props.discriminator) openApiSchema.discriminator = props.discriminator
  }

  // Handle object properties
  if (schema.type === "object" && schema.children && schema.children.length > 0) {
    openApiSchema.properties = {}
    openApiSchema.required = []

    schema.children.forEach((child) => {
      openApiSchema.properties[child.name] = convertSchemaToOpenAPI(child, version)
      if (child.required) {
        openApiSchema.required.push(child.name)
      }
    })

    if (openApiSchema.required.length === 0) {
      delete openApiSchema.required
    }
  }

  // Handle array items
  if (schema.type === "array" && schema.children && schema.children.length > 0) {
    openApiSchema.items = convertSchemaToOpenAPI(schema.children[0], version)
  }

  return openApiSchema
}

function convertEndpointToPath(endpoint: APIEndpoint, version: string): any {
  const operation: any = {}

  if (endpoint.summary) operation.summary = endpoint.summary
  if (endpoint.description) operation.description = endpoint.description

  // Add default response
  operation.responses = {
    "200": {
      description: "Successful response",
    },
  }

  // Add parameters if any
  if (endpoint.parameters && endpoint.parameters.length > 0) {
    operation.parameters = endpoint.parameters
  }

  return operation
}

export function validateOpenAPISpec(
  spec: OpenAPISpec,
): Array<{ type: "error" | "warning"; message: string; path?: string }> {
  const issues: Array<{ type: "error" | "warning"; message: string; path?: string }> = []

  // Basic validation
  if (!spec.info?.title) {
    issues.push({ type: "error", message: "API title is required", path: "info.title" })
  }

  if (!spec.info?.version) {
    issues.push({ type: "error", message: "API version is required", path: "info.version" })
  }

  // Validate paths
  if (Object.keys(spec.paths).length === 0) {
    issues.push({ type: "warning", message: "No API paths defined" })
  }

  // Check for empty paths
  Object.entries(spec.paths).forEach(([path, pathItem]) => {
    if (!pathItem || Object.keys(pathItem).length === 0) {
      issues.push({ type: "warning", message: `Path "${path}" has no operations defined`, path: `paths.${path}` })
    }
  })

  // Validate schemas
  if (spec.components?.schemas) {
    Object.entries(spec.components.schemas).forEach(([name, schema]) => {
      if (!schema.type && !schema.oneOf && !schema.anyOf && !schema.allOf) {
        issues.push({
          type: "warning",
          message: `Schema "${name}" has no type defined`,
          path: `components.schemas.${name}`,
        })
      }
    })
  }

  return issues
}

export function downloadOpenAPISpec(spec: OpenAPISpec, filename = "openapi-spec.json") {
  const blob = new Blob([JSON.stringify(spec, null, 2)], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
