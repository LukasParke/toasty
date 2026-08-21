import type { OpenApiVersion } from "$lib/model/types";

export interface VersionConfig {
  displayName: string;
  supportsNullType: boolean;
  supportsNullableFlag: boolean;
  formats: Record<string, string[]>;
}

const STRING_FORMATS = [
  "date",
  "date-time",
  "password",
  "byte",
  "binary",
  "email",
  "uuid",
  "uri",
  "hostname",
  "ipv4",
  "ipv6",
];
const NUMBER_FORMATS = ["float", "double"]; // int32/int64 handled via integer kind
const INT_FORMATS = ["int32", "int64"];

export const VERSION_CONFIGS: Record<OpenApiVersion, VersionConfig> = {
  "3.1.0": {
    displayName: "OpenAPI 3.1.0",
    supportsNullType: true,
    supportsNullableFlag: false,
    formats: {
      string: STRING_FORMATS,
      number: NUMBER_FORMATS,
      integer: INT_FORMATS,
    },
  },
  "3.0.3": {
    displayName: "OpenAPI 3.0.3",
    supportsNullType: false,
    supportsNullableFlag: true,
    formats: {
      string: STRING_FORMATS,
      number: NUMBER_FORMATS,
      integer: INT_FORMATS,
    },
  },
  "2.0": {
    displayName: "Swagger 2.0",
    supportsNullType: false,
    supportsNullableFlag: false,
    formats: {
      string: STRING_FORMATS,
      number: NUMBER_FORMATS,
      integer: INT_FORMATS,
    },
  },
};

export const OPENAPI_VERSION_LIST: OpenApiVersion[] = ["3.1.0", "3.0.3", "2.0"];

export function isOpenApiVersion(v: string): v is OpenApiVersion {
  return v === "3.1.0" || v === "3.0.3" || v === "2.0";
}
