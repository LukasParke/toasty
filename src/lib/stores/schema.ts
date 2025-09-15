import { writable } from "svelte/store"

export interface SchemaItem {
  id: string
  type: "object" | "array" | "string" | "number" | "integer" | "boolean" | "enum" | "null"
  name: string
  required?: boolean
  description?: string
  format?: string
  children?: SchemaItem[]
  properties?: {
    nullable?: boolean
    readOnly?: boolean
    writeOnly?: boolean
    deprecated?: boolean
    example?: any
    examples?: any[]
    default?: any
    // String constraints
    minLength?: number
    maxLength?: number
    pattern?: string
    // Numeric constraints
    minimum?: number
    maximum?: number
    exclusiveMinimum?: boolean
    exclusiveMaximum?: boolean
    multipleOf?: number
    // Array constraints
    minItems?: number
    maxItems?: number
    uniqueItems?: boolean
    // Object constraints
    minProperties?: number
    maxProperties?: number
    additionalProperties?: boolean | SchemaItem
    // Enum values
    enum?: string[]
    // Composition
    oneOf?: SchemaItem[]
    anyOf?: SchemaItem[]
    allOf?: SchemaItem[]
    not?: SchemaItem
    // Discriminator
    discriminator?: {
      propertyName: string
      mapping?: Record<string, string>
    }
  }
  x?: number
  y?: number
}

export interface APIEndpoint {
  id: string
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  path: string
  summary?: string
  description?: string
  parameters?: any[]
  responses?: Record<string, any>
  x?: number
  y?: number
}

export interface ApiInfo {
  title: string
  version: string
  description?: string
}

export interface Server {
  url: string
  description?: string
}

export type SecurityScheme =
  | { type: "http"; scheme: "bearer" | "basic"; bearerFormat?: string; description?: string }
  | { type: "apiKey"; name: string; in: "query" | "header" | "cookie"; description?: string }
  | { type: "oauth2"; description?: string; flows: Record<string, any> }

export type SecurityRequirement = Record<string, string[]>

export interface SchemaState {
  schemas: SchemaItem[]
  endpoints: APIEndpoint[]
  selectedItem: SchemaItem | APIEndpoint | null
  openApiVersion: string
  info: ApiInfo
  servers: Server[]
  securitySchemes: Record<string, SecurityScheme>
  security: SecurityRequirement[]
}

const initialState: SchemaState = {
  schemas: [],
  endpoints: [],
  selectedItem: null,
  openApiVersion: "3.1.0",
  info: { title: "My API", version: "1.0.0", description: "" },
  servers: [{ url: "https://api.example.com/v1", description: "Production" }],
  securitySchemes: {},
  security: [],
}

export const schemaStore = writable<SchemaState>(initialState)

// Helper functions
export function addSchema(schema: Omit<SchemaItem, "id">) {
  schemaStore.update((state) => ({
    ...state,
    schemas: [...state.schemas, { ...schema, id: crypto.randomUUID() }],
  }))
}

export function addEndpoint(endpoint: Omit<APIEndpoint, "id">) {
  schemaStore.update((state) => ({
    ...state,
    endpoints: [...state.endpoints, { ...endpoint, id: crypto.randomUUID() }],
  }))
}

export function selectItem(item: SchemaItem | APIEndpoint | null) {
  schemaStore.update((state) => ({
    ...state,
    selectedItem: item,
  }))
}

export function updateSchema(id: string, updates: Partial<SchemaItem>) {
  schemaStore.update((state) => ({
    ...state,
    schemas: state.schemas.map((schema) => (schema.id === id ? { ...schema, ...updates } : schema)),
    selectedItem: state.selectedItem?.id === id ? { ...state.selectedItem, ...updates } : state.selectedItem,
  }))
}

export function removeSchema(id: string) {
  schemaStore.update((state) => ({
    ...state,
    schemas: state.schemas.filter((schema) => schema.id !== id),
    selectedItem: state.selectedItem?.id === id ? null : state.selectedItem,
  }))
}

export function replaceSchemas(schemas: SchemaItem[]) {
  schemaStore.update((state) => ({
    ...state,
    schemas,
  }))
}

export function replaceEndpoints(endpoints: APIEndpoint[]) {
  schemaStore.update((state) => ({
    ...state,
    endpoints,
  }))
}

// Info
export function setInfo(info: Partial<ApiInfo>) {
  schemaStore.update((state) => ({ ...state, info: { ...state.info, ...info } }))
}

// Servers
export function addServer(server: Server) {
  schemaStore.update((state) => ({ ...state, servers: [...state.servers, server] }))
}

export function updateServer(index: number, server: Server) {
  schemaStore.update((state) => ({
    ...state,
    servers: state.servers.map((s, i) => (i === index ? server : s)),
  }))
}

export function removeServer(index: number) {
  schemaStore.update((state) => ({
    ...state,
    servers: state.servers.filter((_, i) => i !== index),
  }))
}

// Security Schemes and Requirements
export function addSecurityScheme(key: string, scheme: SecurityScheme) {
  schemaStore.update((state) => ({
    ...state,
    securitySchemes: { ...state.securitySchemes, [key]: scheme },
  }))
}

export function updateSecurityScheme(key: string, scheme: SecurityScheme) {
  schemaStore.update((state) => ({
    ...state,
    securitySchemes: { ...state.securitySchemes, [key]: scheme },
  }))
}

export function removeSecurityScheme(key: string) {
  schemaStore.update((state) => {
    const next = { ...state.securitySchemes }
    delete next[key]
    return { ...state, securitySchemes: next }
  })
}

export function setSecurity(requirements: SecurityRequirement[]) {
  schemaStore.update((state) => ({ ...state, security: requirements }))
}
