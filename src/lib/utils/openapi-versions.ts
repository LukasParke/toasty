export interface OpenAPIVersionConfig {
  version: string
  displayName: string
  supportedTypes: string[]
  supportedFormats: Record<string, string[]>
  features: {
    nullable: boolean
    discriminator: boolean
    oneOf: boolean
    anyOf: boolean
    allOf: boolean
    examples: boolean
    callbacks: boolean
    links: boolean
    webhooks: boolean
  }
  securitySchemes: string[]
}

export const OPENAPI_VERSIONS: Record<string, OpenAPIVersionConfig> = {
  "3.1.0": {
    version: "3.1.0",
    displayName: "OpenAPI 3.1.0",
    supportedTypes: ["null", "boolean", "object", "array", "number", "string", "integer"],
    supportedFormats: {
      string: [
        "date",
        "date-time",
        "time",
        "email",
        "hostname",
        "ipv4",
        "ipv6",
        "uri",
        "uri-reference",
        "uuid",
        "regex",
      ],
      number: ["float", "double"],
      integer: ["int32", "int64"],
    },
    features: {
      nullable: true,
      discriminator: true,
      oneOf: true,
      anyOf: true,
      allOf: true,
      examples: true,
      callbacks: true,
      links: true,
      webhooks: true,
    },
    securitySchemes: ["apiKey", "http", "oauth2", "openIdConnect", "mutualTLS"],
  },
  "3.0.3": {
    version: "3.0.3",
    displayName: "OpenAPI 3.0.3",
    supportedTypes: ["boolean", "object", "array", "number", "string", "integer"],
    supportedFormats: {
      string: ["date", "date-time", "email", "hostname", "ipv4", "ipv6", "uri", "uuid", "byte", "binary", "password"],
      number: ["float", "double"],
      integer: ["int32", "int64"],
    },
    features: {
      nullable: true,
      discriminator: true,
      oneOf: true,
      anyOf: true,
      allOf: true,
      examples: true,
      callbacks: true,
      links: true,
      webhooks: false,
    },
    securitySchemes: ["apiKey", "http", "oauth2", "openIdConnect"],
  },
  "2.0": {
    version: "2.0",
    displayName: "Swagger 2.0",
    supportedTypes: ["boolean", "object", "array", "number", "string", "integer"],
    supportedFormats: {
      string: ["date", "date-time", "email", "hostname", "ipv4", "ipv6", "uri", "byte", "binary", "password"],
      number: ["float", "double"],
      integer: ["int32", "int64"],
    },
    features: {
      nullable: false,
      discriminator: true,
      oneOf: false,
      anyOf: false,
      allOf: true,
      examples: false,
      callbacks: false,
      links: false,
      webhooks: false,
    },
    securitySchemes: ["basic", "apiKey", "oauth2"],
  },
}

export function getVersionConfig(version: string): OpenAPIVersionConfig {
  return OPENAPI_VERSIONS[version] || OPENAPI_VERSIONS["3.1.0"]
}

export function isTypeSupported(version: string, type: string): boolean {
  const config = getVersionConfig(version)
  return config.supportedTypes.includes(type)
}

export function isFormatSupported(version: string, type: string, format: string): boolean {
  const config = getVersionConfig(version)
  return config.supportedFormats[type]?.includes(format) || false
}

export function isFeatureSupported(version: string, feature: keyof OpenAPIVersionConfig["features"]): boolean {
  const config = getVersionConfig(version)
  return config.features[feature]
}

export function getAvailableFormats(version: string, type: string): string[] {
  const config = getVersionConfig(version)
  return config.supportedFormats[type] || []
}
