import { browser } from "$app/environment";
import { newId } from "./id";
import type {
  ApiInfo,
  ComponentEntity,
  ContentState,
  DocumentEntity,
  EntityId,
  HttpMethod,
  OperationEntity,
  OpenApiVersion,
  ParameterEntity,
  ParameterLocation,
  PathEntity,
  SchemaValue,
} from "./types";

const HISTORY_LIMIT = 100;
const UNDO_DEBOUNCE_MS = 400;
const PERSIST_DEBOUNCE_MS = 800;
const STORAGE_KEY = "toasty.workspace.v1";

export interface PersistedWorkspace {
  content: ContentState;
  selection: {
    activeDocId: EntityId;
    selectedId: EntityId | null;
    openTabIds: EntityId[];
  };
}

export interface HistoryEntry {
  label: string;
  snapshot: ContentState;
}

interface PendingTxn {
  label: string;
  snapshot: ContentState;
  timer: ReturnType<typeof setTimeout>;
}

function emptyContent(): ContentState {
  return {
    documents: {},
    components: {},
    paths: {},
    operations: {},
    parameters: {},
  };
}

/** Counts SchemaValue slots anywhere in the tree pointing at targetId. */
function countRefs(value: SchemaValue, targetId: EntityId): number {
  let count = 0;
  const stack: SchemaValue[] = [value];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;
    if (current.kind === "ref" && current.targetId === targetId) count += 1;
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
  return count;
}

export class WorkspaceStore {
  documents = $state<Record<EntityId, DocumentEntity>>({});
  components = $state<Record<EntityId, ComponentEntity>>({});
  paths = $state<Record<EntityId, PathEntity>>({});
  operations = $state<Record<EntityId, OperationEntity>>({});
  parameters = $state<Record<EntityId, ParameterEntity>>({});

  activeDocId = $state<EntityId>("");
  selectedId = $state<EntityId | null>(null);
  openTabIds = $state<EntityId[]>([]);

  past = $state<HistoryEntry[]>([]);
  future = $state<HistoryEntry[]>([]);
  dirty = $state(false);

  private pending: PendingTxn | null = null;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.loadSeed();
  }

  // ------------------------------------------------------------------ history

  private contentState(): ContentState {
    return {
      documents: this.documents,
      components: this.components,
      paths: this.paths,
      operations: this.operations,
      parameters: this.parameters,
    };
  }

  private snapshotContent(): ContentState {
    return $state.snapshot(this.contentState()) as ContentState;
  }

  private applyContent(snapshot: ContentState): void {
    this.documents = snapshot.documents;
    this.components = snapshot.components;
    this.paths = snapshot.paths;
    this.operations = snapshot.operations;
    this.parameters = snapshot.parameters;
  }

  /**
   * Groups mutations into one undoable transaction per burst (400ms debounce).
   * Snapshot captured before the first mutation of the burst, so undo restores
   * pre-burst state. Mutations inside `fn` MUST replace state immutably.
   */
  txn<T>(label: string, fn: () => T): T {
    if (this.pending) {
      clearTimeout(this.pending.timer);
    } else {
      this.pending = {
        label,
        snapshot: this.snapshotContent(),
        timer: setTimeout(() => {}, 0),
      };
    }
    this.pending.timer = setTimeout(() => this.flush(), UNDO_DEBOUNCE_MS);
    try {
      return fn();
    } catch (error) {
      clearTimeout(this.pending.timer);
      this.pending = null;
      throw error;
    }
  }

  flush(): void {
    const pending = this.pending;
    if (!pending) return;
    this.pending = null;
    clearTimeout(pending.timer);
    this.past = [
      ...this.past,
      { label: pending.label, snapshot: pending.snapshot },
    ].slice(-HISTORY_LIMIT);
    this.future = [];
    this.dirty = true;
    this.schedulePersist();
  }

  undo(): void {
    this.flush();
    const entry = this.past[this.past.length - 1];
    if (!entry) return;
    this.past = this.past.slice(0, -1);
    const current = this.snapshotContent();
    this.applyContent(entry.snapshot);
    this.future = [...this.future, { label: entry.label, snapshot: current }];
    this.dirty = true;
    this.schedulePersist();
  }

  redo(): void {
    const entry = this.future[this.future.length - 1];
    if (!entry) return;
    this.future = this.future.slice(0, -1);
    const current = this.snapshotContent();
    this.applyContent(entry.snapshot);
    this.past = [...this.past, { label: entry.label, snapshot: current }].slice(
      -HISTORY_LIMIT,
    );
    this.dirty = true;
    this.schedulePersist();
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  get undoLabel(): string | null {
    const entry = this.past[this.past.length - 1];
    return entry ? entry.label : null;
  }

  get redoLabel(): string | null {
    const entry = this.future[this.future.length - 1];
    return entry ? entry.label : null;
  }

  // ------------------------------------------------------------------ persistence

  schedulePersist(): void {
    if (!browser) return;
    clearTimeout(this.persistTimer ?? undefined);
    this.persistTimer = setTimeout(
      () => this.persistLocal(),
      PERSIST_DEBOUNCE_MS,
    );
  }

  persistLocal(): void {
    if (!browser) return;
    this.persistTimer = null;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(this.exportForStorage()),
      );
    } catch {
      // quota exceeded or storage unavailable — autosave is best-effort
    }
  }

  exportForStorage(): PersistedWorkspace {
    return {
      content: $state.snapshot(this.contentState()) as ContentState,
      selection: {
        activeDocId: this.activeDocId,
        selectedId: this.selectedId,
        openTabIds: this.openTabIds,
      },
    };
  }

  /** Replaces content records with an imported state. Call inside txn() for undoability. */
  applyImport(content: ContentState): void {
    this.documents = content.documents;
    this.components = content.components;
    this.paths = content.paths;
    this.operations = content.operations;
    this.parameters = content.parameters;
  }

  /** Restores a previously persisted workspace. Returns false when unusable. */
  hydrate(raw: string): boolean {
    let parsed: PersistedWorkspace | undefined;
    try {
      parsed = JSON.parse(raw) as PersistedWorkspace;
    } catch {
      return false;
    }
    const content = parsed?.content;
    if (!content || !content.documents) return false;
    this.applyContent(content);
    this.past = [];
    this.future = [];
    this.dirty = false;
    this.pending = null;
    this.activeDocId =
      parsed.selection?.activeDocId ?? Object.keys(content.documents)[0] ?? "";
    this.selectedId = parsed.selection?.selectedId ?? null;
    this.openTabIds = parsed.selection?.openTabIds ?? [];
    return true;
  }

  loadLocal(): boolean {
    if (!browser) return false;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    return this.hydrate(raw);
  }

  loadSeed(): void {
    this.applyContent(createSampleContent());
    this.activeDocId = Object.keys(this.documents)[0] ?? "";
    this.selectedId = null;
    this.openTabIds = [];
    this.dirty = false;
    this.past = [];
    this.future = [];
  }

  markClean(): void {
    this.dirty = false;
  }

  // ------------------------------------------------------------------ documents

  createDocument(
    name: string,
    openApiVersion: OpenApiVersion = "3.1.0",
  ): EntityId {
    const id = newId("doc_");
    const title = name
      .replace(/\.(yaml|yml|json)$/i, "")
      .replace(
        /(^|[-_/])(\w)/g,
        (_m: string, sep: string, c: string) =>
          (sep ? " " : "") + c.toUpperCase(),
      )
      .trim();
    return this.txn(`Create document ${name}`, () => {
      this.documents = {
        ...this.documents,
        [id]: {
          kind: "document",
          id,
          name,
          openApiVersion,
          info: { title: title || name, version: "1.0.0", description: "" },
          servers: [],
          securitySchemes: {},
          security: [],
        },
      };
      this.activeDocId = id;
      return id;
    });
  }

  setDocumentField<K extends keyof DocumentEntity>(
    id: EntityId,
    field: K,
    value: DocumentEntity[K],
    label: string,
  ): void {
    this.txn(label, () => {
      const doc = this.documents[id];
      if (!doc) return;
      this.documents = { ...this.documents, [id]: { ...doc, [field]: value } };
    });
  }

  setInfo(id: EntityId, patch: Partial<ApiInfo>): void {
    this.txn("Edit API info", () => {
      const doc = this.documents[id];
      if (!doc) return;
      this.documents = {
        ...this.documents,
        [id]: { ...doc, info: { ...doc.info, ...patch } },
      };
    });
  }

  deleteDocument(id: EntityId): void {
    this.txn("Delete document", () => {
      const doc = this.documents[id];
      if (!doc) return;
      const removed = new Set<EntityId>([id]);
      const documents = { ...this.documents };
      delete documents[id];
      this.documents = documents;

      const components = { ...this.components };
      for (const [entityId, entity] of Object.entries(this.components)) {
        if (entity.documentId === id) {
          delete components[entityId];
          removed.add(entityId);
        }
      }
      this.components = components;

      const parameters = { ...this.parameters };
      for (const [entityId, entity] of Object.entries(this.parameters)) {
        if (entity.documentId === id) {
          delete parameters[entityId];
          removed.add(entityId);
        }
      }
      this.parameters = parameters;

      const paths = { ...this.paths };
      for (const [pathId, path] of Object.entries(this.paths)) {
        if (path.documentId !== id) continue;
        for (const opId of Object.values(path.operationIds)) {
          if (opId) removed.add(opId);
        }
        delete paths[pathId];
        removed.add(pathId);
      }
      this.paths = paths;

      const operations = { ...this.operations };
      for (const opId of removed) {
        const op = this.operations[opId];
        if (op) delete operations[opId];
      }
      this.operations = operations;

      this.openTabIds = this.openTabIds.filter((tabId) => !removed.has(tabId));
      if (removed.has(this.activeDocId))
        this.activeDocId = Object.keys(this.documents)[0] ?? "";
      if (this.selectedId && removed.has(this.selectedId))
        this.selectedId = null;
    });
  }

  // ------------------------------------------------------------------ components

  addComponent(
    documentId: EntityId,
    name: string,
    value: SchemaValue,
    description?: string,
  ): EntityId {
    const id = newId("cmp_");
    this.txn(`Add schema ${name}`, () => {
      this.components = {
        ...this.components,
        [id]: { kind: "component", id, documentId, name, description, value },
      };
    });
    return id;
  }

  renameComponent(id: EntityId, name: string): void {
    this.txn(`Rename schema to ${name}`, () => {
      const entity = this.components[id];
      if (!entity) return;
      this.components = { ...this.components, [id]: { ...entity, name } };
    });
  }

  setComponentValue(
    id: EntityId,
    value: SchemaValue,
    label = "Edit schema",
  ): void {
    this.txn(label, () => {
      const entity = this.components[id];
      if (!entity) return;
      this.components = { ...this.components, [id]: { ...entity, value } };
    });
  }

  deleteComponent(id: EntityId): void {
    this.txn("Delete schema", () => {
      const entity = this.components[id];
      if (!entity) return;
      const components = { ...this.components };
      delete components[id];
      this.components = components;
      this.openTabIds = this.openTabIds.filter((tabId) => tabId !== id);
      if (this.selectedId === id) this.selectedId = null;
    });
  }

  /** Number of SchemaValue slots across the workspace referencing this entity. */
  usageCount(entityId: EntityId): number {
    let count = 0;
    for (const component of Object.values(this.components))
      count += countRefs(component.value, entityId);
    for (const parameter of Object.values(this.parameters))
      count += countRefs(parameter.value, entityId);
    for (const operation of Object.values(this.operations)) {
      if (operation.requestBody) {
        for (const media of Object.values(operation.requestBody.content)) {
          count += countRefs(media.value, entityId);
        }
      }
      for (const response of operation.responses) {
        for (const media of Object.values(response.content))
          count += countRefs(media.value, entityId);
      }
    }
    return count;
  }

  // ------------------------------------------------------------------ paths & operations

  addPath(documentId: EntityId, path: string): EntityId {
    const id = newId("path_");
    this.txn(`Add path ${path}`, () => {
      this.paths = {
        ...this.paths,
        [id]: { kind: "path", id, documentId, path, operationIds: {} },
      };
    });
    return id;
  }

  updatePath(
    id: EntityId,
    patch: Partial<Pick<PathEntity, "path" | "summary" | "description">>,
  ): void {
    this.txn("Edit path", () => {
      const entity = this.paths[id];
      if (!entity) return;
      this.paths = { ...this.paths, [id]: { ...entity, ...patch } };
    });
  }

  deletePath(id: EntityId): void {
    this.txn("Delete path", () => {
      const entity = this.paths[id];
      if (!entity) return;
      const paths = { ...this.paths };
      delete paths[id];
      this.paths = paths;
      const operations = { ...this.operations };
      const removedOps: EntityId[] = [];
      for (const opId of Object.values(entity.operationIds)) {
        if (opId) {
          delete operations[opId];
          removedOps.push(opId);
        }
      }
      this.operations = operations;
      this.openTabIds = this.openTabIds.filter(
        (tabId) => tabId !== id && !removedOps.includes(tabId),
      );
      if (
        this.selectedId &&
        (this.selectedId === id || removedOps.includes(this.selectedId))
      )
        this.selectedId = null;
    });
  }

  addOperation(pathId: EntityId, method: HttpMethod): EntityId {
    const id = newId("op_");
    this.txn(`Add ${method.toUpperCase()} operation`, () => {
      const path = this.paths[pathId];
      if (!path || path.operationIds[method]) return;
      const operation: OperationEntity = {
        kind: "operation",
        id,
        pathId,
        method,
        tags: [],
        parameterIds: [],
        responses: [
          { id: newId("res_"), status: "200", description: "OK", content: {} },
        ],
      };
      this.operations = { ...this.operations, [id]: operation };
      this.paths = {
        ...this.paths,
        [pathId]: {
          ...path,
          operationIds: { ...path.operationIds, [method]: id },
        },
      };
    });
    return id;
  }

  updateOperation(
    id: EntityId,
    patch: Partial<OperationEntity>,
    label = "Edit operation",
  ): void {
    this.txn(label, () => {
      const entity = this.operations[id];
      if (!entity) return;
      this.operations = { ...this.operations, [id]: { ...entity, ...patch } };
    });
  }

  deleteOperation(id: EntityId): void {
    this.txn("Delete operation", () => {
      const entity = this.operations[id];
      if (!entity) return;
      const operations = { ...this.operations };
      delete operations[id];
      this.operations = operations;
      const path = this.paths[entity.pathId];
      if (path) {
        const operationIds = { ...path.operationIds };
        delete operationIds[entity.method];
        this.paths = { ...this.paths, [path.id]: { ...path, operationIds } };
      }
      this.openTabIds = this.openTabIds.filter((tabId) => tabId !== id);
      if (this.selectedId === id) this.selectedId = null;
    });
  }

  // ------------------------------------------------------------------ parameters

  addParameter(
    documentId: EntityId,
    init: {
      name: string;
      in: ParameterLocation;
      required: boolean;
      description?: string;
      value: SchemaValue;
    },
  ): EntityId {
    const id = newId("prm_");
    this.txn(`Add parameter ${init.name}`, () => {
      this.parameters = {
        ...this.parameters,
        [id]: { kind: "parameter", id, documentId, ...init },
      };
    });
    return id;
  }

  updateParameter(
    id: EntityId,
    patch: Partial<Omit<ParameterEntity, "kind" | "id" | "documentId">>,
    label = "Edit parameter",
  ): void {
    this.txn(label, () => {
      const entity = this.parameters[id];
      if (!entity) return;
      this.parameters = { ...this.parameters, [id]: { ...entity, ...patch } };
    });
  }

  deleteParameter(id: EntityId): void {
    this.txn("Delete parameter", () => {
      const entity = this.parameters[id];
      if (!entity) return;
      const parameters = { ...this.parameters };
      delete parameters[id];
      this.parameters = parameters;
      for (const operation of Object.values(this.operations)) {
        if (!operation.parameterIds.includes(id)) continue;
        this.operations = {
          ...this.operations,
          [operation.id]: {
            ...operation,
            parameterIds: operation.parameterIds.filter((p) => p !== id),
          },
        };
      }
      this.openTabIds = this.openTabIds.filter((tabId) => tabId !== id);
      if (this.selectedId === id) this.selectedId = null;
    });
  }

  attachParameter(operationId: EntityId, parameterId: EntityId): void {
    this.txn("Attach parameter", () => {
      const operation = this.operations[operationId];
      if (!operation || operation.parameterIds.includes(parameterId)) return;
      this.operations = {
        ...this.operations,
        [operationId]: {
          ...operation,
          parameterIds: [...operation.parameterIds, parameterId],
        },
      };
    });
  }

  detachParameter(operationId: EntityId, parameterId: EntityId): void {
    this.txn("Detach parameter", () => {
      const operation = this.operations[operationId];
      if (!operation) return;
      this.operations = {
        ...this.operations,
        [operationId]: {
          ...operation,
          parameterIds: operation.parameterIds.filter((p) => p !== parameterId),
        },
      };
    });
  }

  // ------------------------------------------------------------------ selection

  openEntity(id: EntityId): void {
    if (!this.openTabIds.includes(id))
      this.openTabIds = [...this.openTabIds, id];
    this.selectedId = id;
    if (this.documents[id]) this.activeDocId = id;
  }

  closeTab(id: EntityId): void {
    const index = this.openTabIds.indexOf(id);
    if (index === -1) return;
    this.openTabIds = this.openTabIds.filter((tabId) => tabId !== id);
    if (this.selectedId === id) {
      this.selectedId =
        this.openTabIds[Math.min(index, this.openTabIds.length - 1)] ?? null;
    }
  }

  select(id: EntityId | null): void {
    this.selectedId = id;
  }
}

// ---------------------------------------------------------------------------
// Sample workspace — first-run content demonstrating refs end to end
// ---------------------------------------------------------------------------

export function createSampleContent(): ContentState {
  const content = emptyContent();
  const docId = newId("doc_");
  content.documents[docId] = {
    kind: "document",
    id: docId,
    name: "openapi.yaml",
    openApiVersion: "3.1.0",
    info: {
      title: "Pet Store",
      version: "1.0.0",
      description:
        "A sample API demonstrating references — every payload is a named, reusable schema.",
    },
    servers: [
      { url: "https://petstore.example.com/v1", description: "Production" },
    ],
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
    security: [],
  };

  const petId = newId("cmp_");
  const newPetId = newId("cmp_");
  const errorId = newId("cmp_");
  const tagId = newId("cmp_");
  content.components[petId] = {
    kind: "component",
    id: petId,
    documentId: docId,
    name: "Pet",
    description: "A pet in the store.",
    value: {
      kind: "object",
      properties: [
        {
          id: newId("prop_"),
          name: "id",
          required: true,
          value: {
            kind: "number",
            integer: true,
            constraints: { format: "int64" },
          },
        },
        {
          id: newId("prop_"),
          name: "name",
          required: true,
          value: { kind: "string", constraints: { minLength: 1 } },
        },
        {
          id: newId("prop_"),
          name: "tag",
          required: false,
          value: { kind: "ref", targetId: tagId },
        },
        {
          id: newId("prop_"),
          name: "status",
          required: false,
          value: { kind: "enum", values: ["available", "pending", "sold"] },
        },
      ],
    },
  };
  content.components[newPetId] = {
    kind: "component",
    id: newPetId,
    documentId: docId,
    name: "NewPet",
    description: "Payload for creating a pet.",
    value: {
      kind: "object",
      properties: [
        {
          id: newId("prop_"),
          name: "name",
          required: true,
          value: { kind: "string", constraints: { minLength: 1 } },
        },
        {
          id: newId("prop_"),
          name: "tag",
          required: false,
          value: { kind: "ref", targetId: tagId },
        },
      ],
    },
  };
  content.components[tagId] = {
    kind: "component",
    id: tagId,
    documentId: docId,
    name: "Tag",
    value: {
      kind: "object",
      properties: [
        {
          id: newId("prop_"),
          name: "id",
          required: false,
          value: { kind: "number", integer: true },
        },
        {
          id: newId("prop_"),
          name: "name",
          required: true,
          value: { kind: "string" },
        },
      ],
    },
  };
  content.components[errorId] = {
    kind: "component",
    id: errorId,
    documentId: docId,
    name: "Error",
    value: {
      kind: "object",
      properties: [
        {
          id: newId("prop_"),
          name: "code",
          required: true,
          value: { kind: "number", integer: true },
        },
        {
          id: newId("prop_"),
          name: "message",
          required: true,
          value: { kind: "string" },
        },
      ],
    },
  };

  const listPathId = newId("path_");
  const itemPathId = newId("path_");
  content.paths[listPathId] = {
    kind: "path",
    id: listPathId,
    documentId: docId,
    path: "/pets",
    operationIds: {},
  };
  content.paths[itemPathId] = {
    kind: "path",
    id: itemPathId,
    documentId: docId,
    path: "/pets/{petId}",
    operationIds: {},
  };

  const limitParamId = newId("prm_");
  content.parameters[limitParamId] = {
    kind: "parameter",
    id: limitParamId,
    documentId: docId,
    name: "limit",
    in: "query",
    required: false,
    description: "Maximum number of pets to return.",
    value: {
      kind: "number",
      integer: true,
      constraints: { format: "int32", minimum: 1, maximum: 100 },
    },
  };
  const petIdParamId = newId("prm_");
  content.parameters[petIdParamId] = {
    kind: "parameter",
    id: petIdParamId,
    documentId: docId,
    name: "petId",
    in: "path",
    required: true,
    description: "Numeric id of the pet.",
    value: { kind: "number", integer: true, constraints: { format: "int64" } },
  };

  const listGet = newId("op_");
  const listPost = newId("op_");
  content.operations[listGet] = {
    kind: "operation",
    id: listGet,
    pathId: listPathId,
    method: "get",
    summary: "List pets",
    tags: ["pets"],
    parameterIds: [limitParamId],
    responses: [
      {
        id: newId("res_"),
        status: "200",
        description: "A page of pets.",
        content: {
          "application/json": {
            value: { kind: "array", items: { kind: "ref", targetId: petId } },
          },
        },
      },
      {
        id: newId("res_"),
        status: "default",
        description: "Unexpected error.",
        content: {
          "application/json": { value: { kind: "ref", targetId: errorId } },
        },
      },
    ],
  };
  content.operations[listPost] = {
    kind: "operation",
    id: listPost,
    pathId: listPathId,
    method: "post",
    summary: "Create a pet",
    tags: ["pets"],
    parameterIds: [],
    requestBody: {
      required: true,
      content: {
        "application/json": { value: { kind: "ref", targetId: newPetId } },
      },
    },
    responses: [
      {
        id: newId("res_"),
        status: "201",
        description: "Created.",
        content: {
          "application/json": { value: { kind: "ref", targetId: petId } },
        },
      },
    ],
  };
  content.paths[listPathId].operationIds = { get: listGet, post: listPost };

  const itemGet = newId("op_");
  const itemDelete = newId("op_");
  content.operations[itemGet] = {
    kind: "operation",
    id: itemGet,
    pathId: itemPathId,
    method: "get",
    summary: "Get a pet by id",
    tags: ["pets"],
    parameterIds: [petIdParamId],
    responses: [
      {
        id: newId("res_"),
        status: "200",
        description: "The pet.",
        content: {
          "application/json": { value: { kind: "ref", targetId: petId } },
        },
      },
      {
        id: newId("res_"),
        status: "404",
        description: "Not found.",
        content: {
          "application/json": { value: { kind: "ref", targetId: errorId } },
        },
      },
    ],
  };
  content.operations[itemDelete] = {
    kind: "operation",
    id: itemDelete,
    pathId: itemPathId,
    method: "delete",
    summary: "Delete a pet",
    tags: ["pets"],
    parameterIds: [petIdParamId],
    responses: [
      {
        id: newId("res_"),
        status: "204",
        description: "Deleted.",
        content: {},
      },
    ],
  };
  content.paths[itemPathId].operationIds = { get: itemGet, delete: itemDelete };

  return content;
}

/** Application-wide singleton. Constructor is pure/SSR-safe; browser persistence loads via loadLocal(). */
export const ws = new WorkspaceStore();
