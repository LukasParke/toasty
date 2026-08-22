import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.waitForSelector("aside");
});

test("loads the sample workspace with live preview", async ({ page }) => {
  await expect(page.getByRole("button", { name: "NewPet" })).toBeVisible();
  await expect(page.locator("pre")).toContainText("openapi: 3.1.0");
  await expect(page.locator("pre .tok-key").first()).toBeVisible();
});

test("creating and renaming a schema is reflected in the preview pointer", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Add schema" }).click();
  await page.getByLabel("New schema name").fill("Gadget");
  await page.getByLabel("New schema name").press("Enter");

  await expect(
    page.getByRole("button", { name: "Gadget", exact: true }),
  ).toBeVisible();

  const nameInput = page.getByLabel("Schema name");
  await nameInput.fill("Gizmo");
  await nameInput.press("Tab");
  await expect(
    page.getByRole("button", { name: "Gizmo", exact: true }),
  ).toBeVisible();
});

test("switching a schema kind preserves its properties", async ({ page }) => {
  await page.getByRole("button", { name: "Pet", exact: true }).click();
  const select = page.locator("main select").first();
  await select.selectOption("array");
  await expect(select).toHaveValue("array");
  await select.selectOption("object");
  for (const property of ["id", "name", "tag", "status"]) {
    await expect(
      page.getByLabel(`Property ${property}`, { exact: true }),
    ).toBeVisible();
  }
});

test("command palette adds a path", async ({ page }) => {
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Type a command or search…").fill("add path");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "/new-resource", exact: true }),
  ).toBeVisible();
});

test("undo and redo restore workspace state", async ({ page }) => {
  await page.getByRole("button", { name: "Add a path" }).click();
  await expect(
    page.getByRole("button", { name: "/new-resource", exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(
    page.getByRole("button", { name: "/new-resource", exact: true }),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Redo" }).click();
  await expect(
    page.getByRole("button", { name: "/new-resource", exact: true }),
  ).toBeVisible();
});

test("importing a spec file adds a document", async ({ page }) => {
  await page.setInputFiles('input[type="file"]', {
    name: "gadgets.yaml",
    mimeType: "text/yaml",
    buffer: Buffer.from(
      `openapi: 3.1.0\ninfo:\n  title: Gadgets\n  version: 1.0.0\npaths:\n  /gadgets:\n    get:\n      responses:\n        "200":\n          description: ok\n`,
    ),
  });
  await expect(page.locator("aside").getByText("gadgets.yaml")).toBeVisible();
  await expect(page.locator("pre")).toContainText("title: Gadgets");
});

test("map view renders nodes and opens them in the editor", async ({
  page,
}) => {
  await page.getByRole("tab", { name: "Map" }).click();
  await expect(page.getByLabel("Schema relationship map")).toBeVisible();
  await expect(page.locator('svg g[role="button"]')).not.toHaveCount(0);

  await page
    .locator('svg g[role="button"][aria-label="component: Pet"]')
    .click();
  await page.getByRole("tab", { name: "Editor" }).click();
  await expect(page.locator("main")).toContainText("#/components/schemas/Pet");
});

test("theme toggle persists across reloads", async ({ page }) => {
  await page.locator('header button[aria-label*="lightly buttered"]').click();
  await expect(page.locator("html:not(.dark)")).toHaveCount(1);
  await page.reload();
  await expect(page.locator("html:not(.dark)")).toHaveCount(1);
  await page.locator('header button[aria-label*="midnight toaster"]').click();
  await expect(page.locator("html.dark")).toHaveCount(1);
});

test("deleting a referenced schema surfaces a burnt chip that jumps to the issue", async ({
  page,
}) => {
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Tag" }).click();
  await page.getByRole("button", { name: /Delete/ }).click();
  await expect(page.locator("footer")).toContainText("burnt!");

  await page.locator('footer button[title="Show validation issues"]').click();
  await page
    .locator(
      '[aria-label="Validation issues"] .max-h-80 button:not([disabled])',
    )
    .first()
    .click();
  await expect(page.locator("main")).toContainText("#/components/schemas/");
});
