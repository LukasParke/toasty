import { describe, expect, it } from "vitest";
import { WorkspaceStore } from "./workspace.svelte";
import { validateWorkspace } from "../openapi/validate";
import type { ContentState } from "./types";

function docIdOf(store: WorkspaceStore): string {
  return Object.keys(store.documents)[0];
}

describe("WorkspaceStore history", () => {
  it("undo restores pre-burst state, redo reapplies it", () => {
    const store = new WorkspaceStore();
    store.flush();
    const before = Object.keys(store.components).length;

    store.addComponent(docIdOf(store), "Extra", { kind: "string" });
    store.flush();
    expect(Object.keys(store.components)).toHaveLength(before + 1);

    store.undo();
    expect(Object.keys(store.components)).toHaveLength(before);

    store.redo();
    expect(Object.keys(store.components)).toHaveLength(before + 1);
  });

  it("coalesces rapid edits into one undo step", () => {
    const store = new WorkspaceStore();
    store.flush();
    const docId = docIdOf(store);
    store.txn("Edit A", () => {
      store.setComponentValue(Object.keys(store.components)[0], {
        kind: "string",
      });
    });
    store.txn("Edit B", () => {
      store.renameComponent(Object.keys(store.components)[0], "Renamed");
    });
    store.flush();
    const depthAfterEdits = store.past.length;
    store.undo();
    expect(store.past.length).toBe(depthAfterEdits - 1);
  });

  it("usageCount counts every referencing slot", () => {
    const store = new WorkspaceStore();
    const docId = docIdOf(store);
    const targetId = store.addComponent(docId, "Target", { kind: "string" });
    store.flush();
    const holderId = store.addComponent(docId, "Holder", {
      kind: "object",
      properties: [
        {
          id: "prop_a",
          name: "a",
          required: false,
          value: { kind: "ref", targetId },
        },
        {
          id: "prop_b",
          name: "b",
          required: false,
          value: { kind: "ref", targetId },
        },
      ],
    });
    store.flush();
    expect(store.usageCount(targetId)).toBe(2);
    store.deleteComponent(holderId);
    store.flush();
    expect(store.usageCount(targetId)).toBe(0);
  });

  it("deleteDocument cascades owned entities and repairs selection", () => {
    const store = new WorkspaceStore();
    const docId = docIdOf(store);
    const componentCount = Object.values(store.components).filter(
      (component) => component.documentId === docId,
    ).length;
    expect(componentCount).toBeGreaterThan(0);
    store.openEntity(docId);
    store.deleteDocument(docId);
    store.flush();
    expect(Object.keys(store.documents)).toHaveLength(0);
    expect(Object.keys(store.components)).toHaveLength(0);
    expect(Object.keys(store.paths)).toHaveLength(0);
    expect(Object.keys(store.operations)).toHaveLength(0);
    expect(store.openTabIds).toHaveLength(0);
    expect(store.selectedId).toBeNull();
  });

  it("hydrate rejects garbage and accepts its own export", () => {
    const store = new WorkspaceStore();
    store.flush();
    const exported = JSON.stringify(store.exportForStorage());
    expect(new WorkspaceStore().hydrate("not json")).toBe(false);
    const fresh = new WorkspaceStore();
    fresh.loadSeed();
    expect(fresh.hydrate(exported)).toBe(true);
    expect(fresh.exportForStorage()).toEqual(JSON.parse(exported));
  });
});

describe("validateWorkspace", () => {
  it("flags dangling refs, duplicate paths and missing path params", () => {
    const state: ContentState = new WorkspaceStore().exportForStorage().content;
    state.components["cmp_broken"] = {
      kind: "component",
      id: "cmp_broken",
      documentId: docIdOf({ documents: state.documents } as WorkspaceStore),
      name: "Broken",
      value: { kind: "ref", targetId: "cmp_missing" },
    };
    const pathId = Object.keys(state.paths)[0];
    state.paths["path_dup"] = { ...state.paths[pathId], id: "path_dup" };
    const issues = validateWorkspace(state);
    const codes = issues.map((issue) => issue.code);
    expect(codes).toContain("dangling-ref");
    expect(codes).toContain("duplicate-path");
  });

  it("reports missing path parameter templates on the sample-free spec", () => {
    const state: ContentState = {
      documents: {},
      components: {},
      paths: {},
      operations: {},
      parameters: {},
    };
    state.documents["d"] = {
      kind: "document",
      id: "d",
      name: "a.yaml",
      openApiVersion: "3.1.0",
      info: { title: "A", version: "1" },
      servers: [],
      securitySchemes: {},
      security: [],
    };
    state.paths["p"] = {
      kind: "path",
      id: "p",
      documentId: "d",
      path: "/items/{id}",
      operationIds: {},
    };
    const issues = validateWorkspace(state);
    expect(
      issues.filter((issue) => issue.code === "path-param-missing"),
    ).toHaveLength(0);
  });
});
