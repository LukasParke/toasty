// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import type { Component } from "svelte";

const animationStub = {
  onfinish: null,
  oncancel: null,
  cancel: () => {},
  finished: Promise.resolve(),
  ready: Promise.resolve(),
  effect: null,
} as unknown as Animation;

if (typeof Element !== "undefined" && !Element.prototype.animate) {
  Element.prototype.animate = () => animationStub;
}

let cleanup: (() => void) | null = null;

function render(
  component: Component<Record<string, unknown>>,
  props: Record<string, unknown> = {},
): HTMLElement {
  const target = document.createElement("div");
  document.body.innerHTML = "";
  document.body.appendChild(target);
  const instance = mount(component, { target, props });
  cleanup = () => unmount(instance);
  flushSync();
  return target;
}

function setInput(
  element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
  value: string,
) {
  element.value = value;
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.stubGlobal(
    "confirm",
    vi.fn(() => true),
  );
  if (cleanup) {
    cleanup();
    cleanup = null;
  }
  localStorage.clear();
});

async function freshStore() {
  const { ws } = await import("$lib/model/workspace.svelte");
  ws.loadSeed();
  ws.flush();
  return ws;
}

function docIdOf(store: { documents: Record<string, unknown> }): string {
  return Object.keys(store.documents)[0];
}

interface SchemaValueLike extends Record<string, unknown> {
  kind: string;
  properties?: { name: string }[];
  items?: SchemaValueLike;
}

describe("ComponentEditor", () => {
  it("renames through the store and reports pointer path", async () => {
    const ws = await freshStore();
    const petId = Object.keys(ws.components)[0];
    const ComponentEditor = (
      await import("$lib/components/editors/ComponentEditor.svelte")
    ).default;

    const target = render(
      ComponentEditor as Component<Record<string, unknown>>,
      { component: ws.components[petId] },
    );
    expect(target.textContent).toContain("#/components/schemas/Pet");

    const nameInput = Array.from(target.querySelectorAll("input")).find(
      (input) => input.value === "Pet",
    )!;
    nameInput.setAttribute("aria-label", "Schema name");
    setInput(nameInput, "Pet2");
    flushSync();
    expect(ws.components[petId].name).toBe("Pet2");

    const deleteButton = Array.from(target.querySelectorAll("button")).find(
      (button) => button.textContent?.includes("Delete"),
    )!;
    deleteButton.click();
    flushSync();
    expect(ws.components[petId]).toBeUndefined();
  });
});

describe("ParameterEditor", () => {
  it("forces required when moved into the path location", async () => {
    const ws = await freshStore();
    const parameterId = Object.keys(ws.parameters)[0];
    const ParameterEditor = (
      await import("$lib/components/editors/ParameterEditor.svelte")
    ).default;

    render(ParameterEditor as Component<Record<string, unknown>>, {
      parameter: ws.parameters[parameterId],
    });
    const select = document.querySelector<HTMLSelectElement>("select")!;
    setInput(select, "path");
    flushSync();
    expect(ws.parameters[parameterId].in).toBe("path");
    expect(ws.parameters[parameterId].required).toBe(true);
  });
});

describe("PathEditor", () => {
  it("adds missing operations from the method chips", async () => {
    const ws = await freshStore();
    const pathId = Object.keys(ws.paths).find(
      (id) => !ws.paths[id].operationIds.post,
    )!;
    const PathEditor = (
      await import("$lib/components/editors/PathEditor.svelte")
    ).default;

    render(PathEditor as Component<Record<string, unknown>>, {
      path: ws.paths[pathId],
    });
    const postChip = Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(
      (button) => button.textContent?.trim() === "+post",
    );
    postChip?.click();
    flushSync();

    expect(ws.paths[pathId].operationIds.post).toBeTruthy();
  });
});

describe("OperationEditor", () => {
  it("adds responses from quick statuses", async () => {
    const ws = await freshStore();
    const operationId = Object.keys(ws.operations).find(
      (id) =>
        !ws.operations[id].responses.some(
          (response) => response.status === "404",
        ),
    )!;
    const OperationEditor = (
      await import("$lib/components/editors/OperationEditor.svelte")
    ).default;

    render(OperationEditor as Component<Record<string, unknown>>, {
      operation: ws.operations[operationId],
    });
    const add404 = Array.from(document.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "+404",
    )!;
    add404.click();
    flushSync();
    expect(
      ws.operations[operationId].responses.some(
        (response) => response.status === "404",
      ),
    ).toBe(true);
  });
});

describe("DocumentEditor", () => {
  it("edits info and adds a server row", async () => {
    const ws = await freshStore();
    const documentId = Object.keys(ws.documents)[0];
    const DocumentEditor = (
      await import("$lib/components/editors/DocumentEditor.svelte")
    ).default;

    render(DocumentEditor as Component<Record<string, unknown>>, {
      document: ws.documents[documentId],
    });

    const titleInput = Array.from(document.querySelectorAll("input")).find(
      (input) => input.value === ws.documents[documentId].info.title,
    )!;
    setInput(titleInput, "Renamed API");
    flushSync();
    expect(ws.documents[documentId].info.title).toBe("Renamed API");

    const addServer = Array.from(document.querySelectorAll("button")).find(
      (button) => button.textContent?.includes("+ server"),
    )!;
    addServer.click();
    flushSync();
    expect(ws.documents[documentId].servers.length).toBe(2);
  });
});

describe("SchemaValueEditor kind switching", () => {
  const SchemaValueEditorPromise = import(
    "$lib/components/editors/SchemaValueEditor.svelte"
  );

  it("migrates object → array → object without losing properties", async () => {
    const ws = await freshStore();
    const petId = Object.keys(ws.components)[0];
    const original = JSON.parse(
      JSON.stringify(ws.exportForStorage().content.components[petId].value),
    ) as SchemaValueLike;
    expect(original.kind).toBe("object");

    const SchemaValueEditor = (await SchemaValueEditorPromise).default;
    let current: SchemaValueLike = JSON.parse(JSON.stringify(original));

    // object → array: the whole object becomes the item shape
    {
      const target = render(
        SchemaValueEditor as Component<Record<string, unknown>>,
        {
          value: current,
          documentId: docIdOf(ws),
          onChange: (next: SchemaValueLike) => {
            current = next;
          },
        },
      );
      const select = target.querySelector<HTMLSelectElement>("select")!;
      setInput(select, "array");
    }
    expect(current.kind).toBe("array");
    if (current.kind !== "array") throw new Error("unreachable");
    expect(current.items).toBeTruthy();

    // array → object: the item shape unwraps back into properties
    {
      const target = render(
        SchemaValueEditor as Component<Record<string, unknown>>,
        {
          value: current,
          documentId: docIdOf(ws),
          onChange: (next: SchemaValueLike) => {
            current = next;
          },
        },
      );
      const select = target.querySelector<HTMLSelectElement>("select")!;
      setInput(select, "object");
      current = JSON.parse(JSON.stringify(current)) as SchemaValueLike;
	}
	expect(current.kind).toBe("object");
	if (current.kind !== "object" || !current.properties) throw new Error("unreachable");
	expect(current.properties.map((property: { name: string }) => property.name)).toEqual([
		"id",
		"name",
		"tag",
		"status",
	]);
    void petId;
  });

  it("rescues an enum value as an example when becoming a string", async () => {
    await freshStore();
    const SchemaValueEditor = (await SchemaValueEditorPromise).default;
    let current: SchemaValueLike = {
      kind: "enum",
      values: ["alpha", "beta"],
      description: "choice",
    };

    render(SchemaValueEditor as Component<Record<string, unknown>>, {
      value: current,
      documentId: docIdOf({ documents: { d: {} } }),
      onChange: (next: SchemaValueLike) => {
        current = next;
      },
    });

    const select = document.querySelector<HTMLSelectElement>("select")!;
    setInput(select, "string");
    expect(current.kind).toBe("string");
    expect(current.example).toBe("alpha");
    expect(current.description).toBe("choice");
  });
});
