import type {
  ContentState,
  EntityId,
  SchemaValue,
  ValidationIssue,
} from "$lib/model/types";

const PATH_TEMPLATE = /\{([^{}]+)\}/g;

function pathTemplateNames(path: string): string[] {
  const names: string[] = [];
  for (const match of path.matchAll(PATH_TEMPLATE)) names.push(match[1]);
  return names;
}

function walkRefs(
  value: SchemaValue,
  visit: (ref: { targetId: EntityId; unresolvedPointer?: string }) => void,
): void {
  const stack: SchemaValue[] = [value];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;
    if (current.kind === "ref") visit(current);
    switch (current.kind) {
      case "array":
        if (current.items) stack.push(current.items);
        break;
      case "object":
        for (const property of current.properties) stack.push(property.value);
        if (
          current.additionalProperties &&
          typeof current.additionalProperties !== "boolean"
        ) {
          stack.push(current.additionalProperties);
        }
        break;
      case "oneOf":
      case "anyOf":
      case "allOf":
        stack.push(...current.options);
        break;
      case "not":
        stack.push(current.value);
        break;
      default:
        break;
    }
  }
}

/**
 * Whole-workspace structural validation. Pure; returns issues sorted errors-first.
 * Covers: dangling refs, duplicate names/paths, path-template mismatches, missing
 * descriptions, empty enums, undefined security schemes, version-specific nullability.
 */
export function validateWorkspace(state: ContentState): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (issue: ValidationIssue) => issues.push(issue);

  for (const doc of Object.values(state.documents)) {
    if (!doc.info.title.trim()) {
      add({
        severity: "error",
        code: "info-title-missing",
        message: `${doc.name}: info.title is required`,
        documentId: doc.id,
      });
    }
    if (!doc.info.version.trim()) {
      add({
        severity: "error",
        code: "info-version-missing",
        message: `${doc.name}: info.version is required`,
        documentId: doc.id,
      });
    }

    // duplicate component / parameter names within the document
    const seenNames = new Map<string, string>();
    for (const component of Object.values(state.components)) {
      if (component.documentId !== doc.id) continue;
      const previous = seenNames.get(component.name);
      if (previous) {
        add({
          severity: "error",
          code: "duplicate-name",
          message: `${doc.name}: duplicate schema name "${component.name}"`,
          documentId: doc.id,
          entityId: component.id,
        });
      } else {
        seenNames.set(component.name, component.id);
      }
    }
    const seenParams = new Map<string, string>();
    for (const parameter of Object.values(state.parameters)) {
      if (parameter.documentId !== doc.id) continue;
      const key = `${parameter.in}:${parameter.name}`;
      const previous = seenParams.get(key);
      if (previous) {
        add({
          severity: "error",
          code: "duplicate-name",
          message: `${doc.name}: duplicate ${parameter.in} parameter "${parameter.name}"`,
          documentId: doc.id,
          entityId: parameter.id,
        });
      } else {
        seenParams.set(key, parameter.id);
      }
    }

    // duplicate path strings within the document
    const seenPaths = new Map<string, string>();
    for (const path of Object.values(state.paths)) {
      if (path.documentId !== doc.id) continue;
      const previous = seenPaths.get(path.path);
      if (previous) {
        add({
          severity: "error",
          code: "duplicate-path",
          message: `${doc.name}: duplicate path "${path.path}"`,
          documentId: doc.id,
          entityId: path.id,
        });
      } else {
        seenPaths.set(path.path, path.id);
      }
    }

    // dangling refs from every schema-bearing slot owned by this document
    const checkValue = (value: SchemaValue, entityId: EntityId) => {
      walkRefs(value, (ref) => {
        if (ref.unresolvedPointer) {
          add({
            severity: "error",
            code: "dangling-ref",
            message: `${doc.name}: unresolved reference "${ref.unresolvedPointer}"`,
            documentId: doc.id,
            entityId,
          });
          return;
        }
        const known =
          state.components[ref.targetId] ?? state.parameters[ref.targetId];
        if (!known) {
          add({
            severity: "error",
            code: "dangling-ref",
            message: `${doc.name}: reference target no longer exists`,
            documentId: doc.id,
            entityId,
          });
        }
      });
    };
    for (const component of Object.values(state.components)) {
      if (component.documentId !== doc.id) continue;
      checkValue(component.value, component.id);
      if (component.value.kind === "null" && doc.openApiVersion !== "3.1.0") {
        add({
          severity: "error",
          code: "null-type-version",
          message: `${doc.name}: null type requires OpenAPI 3.1 ("${component.name}")`,
          documentId: doc.id,
          entityId: component.id,
        });
      }
      if (
        component.value.kind === "enum" &&
        component.value.values.length === 0
      ) {
        add({
          severity: "error",
          code: "empty-enum",
          message: `${doc.name}: enum has no values ("${component.name}")`,
          documentId: doc.id,
          entityId: component.id,
        });
      }
    }
    for (const parameter of Object.values(state.parameters)) {
      if (parameter.documentId !== doc.id) continue;
      checkValue(parameter.value, parameter.id);
    }

    // operations: templates, responses, security
    for (const path of Object.values(state.paths)) {
      if (path.documentId !== doc.id) continue;
      const templateNames = pathTemplateNames(path.path);
      for (const opId of Object.values(path.operationIds)) {
        if (!opId) continue;
        const operation = state.operations[opId];
        if (!operation) continue;

        const declaredPathParams = operation.parameterIds
          .map((id) => state.parameters[id])
          .filter((parameter) => parameter && parameter.in === "path")
          .map((parameter) => parameter.name);
        for (const name of templateNames) {
          if (!declaredPathParams.includes(name)) {
            add({
              severity: "error",
              code: "path-param-missing",
              message: `${doc.name}: ${operation.method.toUpperCase()} ${path.path} is missing path parameter "{${name}}"`,
              documentId: doc.id,
              entityId: operation.id,
            });
          }
        }
        for (const name of declaredPathParams) {
          if (!templateNames.includes(name)) {
            add({
              severity: "warning",
              code: "path-param-extra",
              message: `${doc.name}: ${operation.method.toUpperCase()} ${path.path} declares path parameter "${name}" not present in the template`,
              documentId: doc.id,
              entityId: operation.id,
            });
          }
        }
        if (operation.responses.length === 0) {
          add({
            severity: "warning",
            code: "no-responses",
            message: `${doc.name}: ${operation.method.toUpperCase()} ${path.path} has no responses`,
            documentId: doc.id,
            entityId: operation.id,
          });
        }
        for (const response of operation.responses) {
          if (!response.description?.trim()) {
            add({
              severity: "warning",
              code: "response-description-missing",
              message: `${doc.name}: response ${response.status} on ${operation.method.toUpperCase()} ${path.path} has no description`,
              documentId: doc.id,
              entityId: operation.id,
            });
          }
        }
      }
    }

    // document-level: security requirements must reference defined schemes
    for (const requirement of doc.security) {
      for (const [schemeName] of Object.entries(requirement)) {
        if (!doc.securitySchemes[schemeName]) {
          add({
            severity: "error",
            code: "unknown-security-scheme",
            message: `${doc.name}: security requirement references undefined scheme "${schemeName}"`,
            documentId: doc.id,
          })
        }
      }
    }
  }

  const severityRank = { error: 0, warning: 1 } as const
  return issues.sort((a, b) => severityRank[a.severity] - severityRank[b.severity])
}
