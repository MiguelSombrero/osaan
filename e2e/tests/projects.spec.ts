import { test, expect, type APIRequestContext } from "@playwright/test";
import { expectFocusInSight, tabTo } from "./support/keyboard";
import { accountMenu, authFile } from "./support/sign-in";

const createLabel = /^(create project|luo projekti)$/i;
const projectName = /^(project name|projektin nimi)$/i;
const projectDescription = /^(description|kuvaus)/i;
const projectsLabel = /^(projects|projektit)$/i;
const notFound = /^(page not found|sivua ei löydy)$/i;
const unknownId = "00000000-0000-4000-8000-000000000001";

async function cleanProject(request: APIRequestContext, name: string) {
  const list = await request.get("/api/projects");
  expect(list.status()).toBe(200);
  const project = (await list.json()).find((project: { name: string }) => project.name === name);
  if (project) expect((await request.delete(`/api/projects/${project.id}`)).status()).toBe(204);
}

test.describe("projects as mikko", () => {
  test.use({ storageState: authFile("mikko") });

  test("creates a project with the keyboard and finds it on a fresh list", async ({ page, browserName }) => {
    const name = `e2e-projects-${browserName}`;
    const description = "Keyboard-created Osaan project";
    await cleanProject(page.request, name);
    try {
      await page.goto("/projects");
      await expect(page.getByRole("button", { name: accountMenu })).toBeVisible();
      await expect(page.getByRole("navigation").getByRole("link", { name: projectsLabel })).toHaveCount(2);
      const create = page.getByRole("button", { name: createLabel });
      await tabTo(page, create);
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      const nameField = dialog.getByRole("textbox", { name: projectName });
      await expect(nameField).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(create).toBeFocused();

      await page.keyboard.press("Enter");
      await expect(nameField).toBeFocused();
      await page.keyboard.type(name);
      const descriptionField = dialog.getByRole("textbox", { name: projectDescription });
      await tabTo(page, descriptionField);
      await page.keyboard.type(description);
      await tabTo(page, dialog.getByRole("button", { name: createLabel }));
      await expectFocusInSight(page);
      await page.keyboard.press("Enter");

      await expect(page).toHaveURL(/\/projects\/[0-9a-f-]+$/);
      await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
      await expect(page.getByText(description)).toBeVisible();
      await page.goto("/projects");
      await page.reload();
      await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();
    } finally {
      await cleanProject(page.request, name);
    }
  });

  test("another manager's project looks the same as an unknown project", async ({ page, browser, browserName }) => {
    const sari = await browser.newContext({ storageState: authFile("sari"), baseURL: test.info().project.use.baseURL, ignoreHTTPSErrors: true });
    const name = `e2e-projects-owner-${browserName}`;
    const description = "Only Sari can see this project";
    try {
      await cleanProject(sari.request, name);
      const response = await sari.request.post("/api/projects", { data: { name, description } });
      expect(response.status()).toBe(201);
      const project: { id: string } = await response.json();
      const ownerPage = await sari.newPage();
      await ownerPage.goto(`/projects/${project.id}`);
      await expect(ownerPage.getByRole("heading", { name, exact: true })).toBeVisible();
      await expect(ownerPage.getByText(description)).toBeVisible();
      for (const id of [project.id, unknownId]) {
        await page.goto(`/projects/${id}`);
        await expect(page.getByRole("heading", { level: 1, name: notFound })).toBeVisible();
        expect((await page.request.get(`/api/projects/${id}`)).status()).toBe(404);
      }
    } finally {
      try {
        await cleanProject(sari.request, name);
      } finally {
        await sari.close();
      }
    }
  });
});

test.describe("projects as liisa", () => {
  test.use({ storageState: authFile("liisa") });

  test("the navigation hides Projects and both pages return 404", async ({ page }) => {
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 800 });
      const managerCheck = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/auth/manager");
      await page.goto("/");
      await expect(page.getByRole("button", { name: accountMenu })).toBeVisible();
      const permissions = await managerCheck;
      expect(await permissions.json()).toMatchObject({ isManager: false });
      await expect(page.getByRole("link", { name: projectsLabel })).toHaveCount(0);
    }
    for (const path of ["/projects", `/projects/${unknownId}`]) {
      expect((await page.goto(path))?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1, name: notFound })).toBeVisible();
    }
  });
});
