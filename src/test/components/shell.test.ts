// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import type { Component } from "svelte";
import type { SchemaValue } from "$lib/model/types";

let cleanup: (() => void) | null = null;

function objectProperties(
  state: import("$lib/model/types").ContentState,
  componentId: string,
): { name: string; value: SchemaValue }[] {
  const value = state.components[componentId].value;
  if (value.kind !== "object") throw new Error("expected object schema");
  return value.properties;
}

// happy-dom lacks the Web Animations API that Svelte transitions use.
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

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  if (cleanup) {
    cleanup();
    cleanup = null;
  }
});

describe("TabBar", () => {
  it("lists open tabs and closes on demand", async () => {
    const { ws } = await import("$lib/model/workspace.svelte");
    ws.loadSeed();
    const ids = Object.keys(ws.components).slice(0, 2);
    ws.openEntity(ids[0]);
    ws.openEntity(ids[1]);
    ws.select(ids[0]);
    flushSync();

    const TabBar = (await import("$lib/components/shell/TabBar.svelte"))
      .default;
    const target = render(TabBar as Component<Record<string, unknown>>);

    expect(target.querySelectorAll(".h-9 > div").length).toBe(2);

    const closeButton = Array.from(
      target.querySelectorAll<HTMLButtonElement>(".h-9 > div button"),
    ).pop();
    closeButton?.click();
    flushSync();
    expect(ws.openTabIds.length).toBe(1);
  });
});

describe("StatusBar", () => {
  it("shows counts and flips to burnt when a reference dangles", async () => {
    const { ws } = await import("$lib/model/workspace.svelte");
    ws.loadSeed();
    const StatusBar = (await import("$lib/components/shell/StatusBar.svelte"))
      .default;
    const target = render(StatusBar as Component<Record<string, unknown>>);

    expect(target.textContent).toContain("2 paths");
    expect(target.textContent?.includes("perfectly toasted")).toBe(true);

    const petId = Object.keys(ws.components)[0];
    const broken = structuredClone(ws.exportForStorage().content);
    objectProperties(broken, petId)[1].value = { kind: "ref", targetId: "gone" };
    ws.applyImport(broken);
    ws.flush();
    flushSync();

    const chip = Array.from(target.querySelectorAll<HTMLButtonElement>("footer button")).find(
      (button) => button.textContent?.includes("burnt"),
    );
    expect(chip).toBeTruthy();

    chip!.click();
    flushSync();
    expect(
      document.querySelector('[aria-label="Validation issues"]'),
    ).toBeTruthy();
  });

  it("jumps from an issue row to the offending entity", async () => {
    const { ws } = await import("$lib/model/workspace.svelte");
    ws.loadSeed();
    const petId = Object.keys(ws.components)[0];
    const broken = structuredClone(ws.exportForStorage().content);
    objectProperties(broken, petId)[1].value = { kind: "ref", targetId: "gone" };
    ws.applyImport(broken);
    ws.flush();
    flushSync();

    const StatusBar = (await import("$lib/components/shell/StatusBar.svelte"))
      .default;
    render(StatusBar as Component<Record<string, unknown>>);
    const chip = Array.from(document.querySelectorAll<HTMLButtonElement>("footer button")).find(
      (button) => button.textContent?.includes("burnt"),
    )!;
    chip.click();
    flushSync();

    const row = document.querySelector(
      '[aria-label="Validation issues"] .max-h-80 button:not([disabled])',
    ) as HTMLButtonElement;
    row.click();
    flushSync();

    expect(ws.selectedId).toBe(petId);
  });
});

describe("ThemeToggle", () => {
  it("toggles the dark class on <html> and persists the choice", async () => {
    document.documentElement.classList.add("dark");
    const ThemeToggle = (
      await import("$lib/components/shell/ThemeToggle.svelte")
    ).default;
    const target = render(ThemeToggle as Component<Record<string, unknown>>);

    const button = target.querySelector("button")!;
    button.click();
    flushSync();
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(localStorage.getItem("toasty.theme")).toBe("light");

    button.click();
    flushSync();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("toasty.theme")).toBe("dark");
  });
});

describe("PreviewPane", () => {
  it("renders highlighted tokens after the debounce and copies to clipboard", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
      writable: true,
    });

    const { ws } = await import("$lib/model/workspace.svelte");
    ws.loadSeed();
    const PreviewPane = (
      await import("$lib/components/shell/PreviewPane.svelte")
    ).default;
    const target = render(PreviewPane as Component<Record<string, unknown>>);

    await vi.advanceTimersByTimeAsync(300);
    expect(target.querySelector("pre .tok-key")).toBeTruthy();
    expect(target.querySelector("pre .tok-str")).toBeTruthy();

    const copyButton = target.querySelector(
      'button[aria-label="Copy spec to clipboard"]',
    ) as HTMLButtonElement;
    copyButton.click();
    await vi.advanceTimersByTimeAsync(50);
    expect(writeText).toHaveBeenCalled();

    const jsonButton = Array.from(target.querySelectorAll("button")).find(
      (button) => button.textContent === "json",
    )!;
    jsonButton.click();
    await vi.advanceTimersByTimeAsync(400);
    expect(target.querySelector("pre")?.textContent).toContain("{");
    vi.useRealTimers();
  });
});

describe("Sidebar", () => {
  function pressEnter(element: HTMLInputElement) {
    element.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
  }

  it("creates paths and schemas from the inline inputs", async () => {
    const { ws } = await import("$lib/model/workspace.svelte");
    ws.loadSeed();
    const Sidebar = (await import("$lib/components/shell/Sidebar.svelte"))
      .default;
    const target = render(Sidebar as Component<Record<string, unknown>>);
    const beforePaths = Object.keys(ws.paths).length;

    (
      target.querySelector('button[aria-label="Add path"]') as HTMLButtonElement
    ).click();
    flushSync();
    const pathInput = target.querySelector(
      'input[aria-label="New path"]',
    ) as HTMLInputElement;
    pathInput.value = "/widgets";
    pathInput.dispatchEvent(new Event("input", { bubbles: true }));
    pressEnter(pathInput);
    flushSync();
    expect(Object.keys(ws.paths).length).toBe(beforePaths + 1);
    (
      target.querySelector(
        'button[aria-label="Add schema"]',
      ) as HTMLButtonElement
    ).click();
    flushSync();
    const schemaInput = target.querySelector(
      'input[aria-label="New schema name"]',
    ) as HTMLInputElement;
    schemaInput.value = "Widget";
    schemaInput.dispatchEvent(new Event("input", { bubbles: true }));
    pressEnter(schemaInput);
    flushSync();
    expect(
      Object.values(ws.components).some(
        (component) => component.name === "Widget",
      ),
    ).toBe(true);
  });

  it("filters entries by query", async () => {
    const { ws } = await import("$lib/model/workspace.svelte");
    ws.loadSeed();
    const Sidebar = (await import("$lib/components/shell/Sidebar.svelte"))
      .default;
    const target = render(Sidebar as Component<Record<string, unknown>>);

    const filter = target.querySelector(
      'input[aria-label="Filter sidebar"]',
    ) as HTMLInputElement;
    filter.value = "Pet";
    filter.dispatchEvent(new Event("input", { bubbles: true }));
    flushSync();

    const visible = Array.from(target.querySelectorAll("aside button"))
      .map((button) => button.textContent!.trim())
      .filter((text) => /^\/|^Pet$|^NewPet$/.test(text));
    expect(visible.length).toBeGreaterThan(0);
    expect(visible.some((text) => text.includes("/gadgets"))).toBe(false);
  });
});

describe("CommandPalette", () => {
  it("searches actions and runs the selection on Enter", async () => {
    const { ws } = await import("$lib/model/workspace.svelte");
    ws.loadSeed();
    const CommandPalette = (
      await import("$lib/components/shell/CommandPalette.svelte")
    ).default;
    const onClose = vi.fn();
    const onImportFile = vi.fn();
    const target = render(
      CommandPalette as Component<Record<string, unknown>>,
      {
        open: true,
        onClose,
        onImportFile,
      },
    );

    const input = target.querySelector<HTMLInputElement>(
      "input[role=combobox]",
    )!;
    input.value = "add path";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    flushSync();

    const pathsBefore = Object.keys(ws.paths).length;
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    flushSync();

    expect(Object.keys(ws.paths).length).toBe(pathsBefore + 1);
    expect(onClose).toHaveBeenCalled();
  });

  it("closes on escape without running anything", async () => {
    const { ws } = await import("$lib/model/workspace.svelte");
    ws.loadSeed();
    const CommandPalette = (
      await import("$lib/components/shell/CommandPalette.svelte")
    ).default;
    const onClose = vi.fn();
    render(CommandPalette as Component<Record<string, unknown>>, {
      open: true,
      onClose,
      onImportFile: vi.fn(),
    });

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    flushSync();
    expect(onClose).toHaveBeenCalled();
  });
});
