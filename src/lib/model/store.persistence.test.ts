// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setBrowser } from "../../test/app-environment-mock";

let store: import("$lib/model/workspace.svelte").WorkspaceStore;

beforeEach(async () => {
  vi.useFakeTimers();
  localStorage.clear();
  const mod = await import("$lib/model/workspace.svelte");
  store = mod.ws ?? new mod.WorkspaceStore();
  store.loadSeed();
  store.markClean();
});

describe("persistence paths with browser semantics", () => {
  it("flush schedules an autosave that lands in localStorage", async () => {
    setBrowser(true);
    const componentId = Object.keys(store.components)[0];
    store.renameComponent(componentId, "Persisted");
    store.flush();

    // debounced write fires at 800ms
    vi.advanceTimersByTime(900);
    expect(localStorage.getItem("toasty.workspace.v1")).toContain("Persisted");

    // a second burst re-schedules instead of double-writing
    store.renameComponent(componentId, "RenamedAgain");
    store.flush();
    vi.advanceTimersByTime(900);
    expect(localStorage.getItem("toasty.workspace.v1")).toContain(
      "RenamedAgain",
    );
  });

  it("loadLocal restores the persisted workspace", async () => {
    setBrowser(true);
    store.renameComponent(Object.keys(store.components)[0], "RoundTrip");
    store.flush();
    vi.advanceTimersByTime(900);

    const fresh = new (store.constructor as { new (): typeof store })();
    fresh.loadSeed();
    expect(fresh.loadLocal()).toBe(true);
    expect(
      Object.values(fresh.components).some(
        (component) => component.name === "RoundTrip",
      ),
    ).toBe(true);
  });

  it("markClean clears the dirty flag", async () => {
    setBrowser(true);
    store.renameComponent(Object.keys(store.components)[0], "Dirty");
    store.flush();
    expect(store.dirty).toBe(true);
    store.markClean();
    expect(store.dirty).toBe(false);
  });

  it("hydrate fills defaults when selection metadata is absent", () => {
    const content = JSON.stringify({
      content: store.exportForStorage().content,
    });
    expect(store.hydrate(content)).toBe(true);
    expect(store.activeDocId).not.toBe("");
  });
});
