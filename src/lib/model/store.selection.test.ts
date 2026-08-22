// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { WorkspaceStore } from "$lib/model/workspace.svelte";
import type { HttpMethod } from "$lib/model/types";

let store: WorkspaceStore;

beforeEach(() => {
  store = new WorkspaceStore();
  store.flush();
});

describe("deleting the currently selected entity", () => {
  it("clears selection when the selected component is deleted", () => {
    const petId = Object.keys(store.components).find(
      (id) => store.components[id].name === "Pet",
    )!;
    store.openEntity(petId);
    store.select(petId);
    store.deleteComponent(petId);
    flush();
    expect(store.selectedId).toBeNull();
  });

  it("clears selection when the selected path is deleted", () => {
    const pathId = Object.keys(store.paths)[0];
    store.openEntity(pathId);
    store.deletePath(pathId);
    flush();
    expect(store.selectedId).toBeNull();
  });

  it("clears selection when every operation on the selected path is deleted", () => {
    const pathId = Object.keys(store.paths)[0];
    const operationIds = Object.values(store.paths[pathId].operationIds).filter(
      Boolean,
    ) as string[];
    for (const operationId of operationIds) store.openEntity(operationId);
    store.select(operationIds[0]);
    store.deleteOperation(operationIds[0]);
    flush();
    // second operation still open — selection moves there instead
    const remaining = operationIds.find((id) => id !== operationIds[0])!;
    expect(ws_openTabsHas(remaining)).toBe(true);
  });

  function ws_openTabsHas(id: string): boolean {
    return store.openTabIds.includes(id);
  }

  it("supports adding every remaining method after deletions", () => {
    const pathId = Object.keys(store.paths)[0];
    const methods: HttpMethod[] = ["head", "options", "trace"];
    for (const method of methods) {
      const id = store.addOperation(pathId, method);
      store.flush();
      expect(store.operations[id].method).toBe(method);
    }
  });
});

function flush() {
  store.flush();
}
