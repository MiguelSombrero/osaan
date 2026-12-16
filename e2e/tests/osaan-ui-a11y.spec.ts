import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Locator, type Page, type Route } from "@playwright/test";
import {
  accountMenu,
  authFile,
  phoneMenu,
  signIn,
  signInButton,
  signOut,
  userMenu,
} from "./support/sign-in";

// The accessibility gate: WCAG 2.2 AA on every page of osaan-ui. A new page or state is added to
// `scenes`. No axe rule is turned off and no element excluded without the PO's approval.
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const searchSkills = /^(search skills…|hae osaamisia…)$/i;
const addSkill = /^(add a skill…|lisää osaaminen…)$/i;
const skillCombo = /^(type a skill name…|kirjoita osaamisen nimi…)$/i;
const saveProfile = /^(save profile|tallenna profiili)$/i;
const profileSaved = /(profile saved|profiili tallennettu)/i;
const searchEmployees = /^(search employees|hae työntekijöitä)$/i;
const addToTeam = /^(add to team|lisää tiimiin)/i;
const openTeam = /^(my team|tiimini)/i;
const openWatch = /^(open the watch|avaa vahti)$/i;
const closeWatch = /^(close watch|sulje vahti)$/i;
const subscribeSearch = /^(subscribe to search|tilaa haku)$/i;
const subscribedSearch = /^(subscribed search|tilattu haku)$/i;
const subscribedButton = /^(subscribed|tilattu)$/i;
const subscriptionAdded = /(subscription added|tilaus lisätty)/i;
const subscriptionRemoved = /(subscription removed|tilaus poistettu)/i;
const addFailed = /(could not add the subscription|tilausta ei voitu lisätä)/i;
const noSubscriptions = /^(no subscriptions\.|ei tilauksia\.)$/i;
const loadingSubscriptions = /(loading subscriptions|ladataan tilauksia)/i;
const removeSubscription = /^(remove subscription|poista tilaus)/i;
const findTalent = /^(find talent|etsi osaajia)$/i;
const subscriptions = /^(subscriptions|tilaukset)$/i;
const home = /^(home|etusivu)$/i;
const skipToContent = /^(skip to content|siirry sisältöön)$/i;
const mySkills = /^(my skills|osaamiseni)$/i;
const deleteSkill = /^(remove skill|poista osaaminen)$/i;
const confirmDelete = /^(remove|poista)$/i;
const cancel = /^(cancel|peruuta)$/i;
const rate = (level: number) => new RegExp(`^${level} — `);
// The phone's button in the title band, which opens the competences over the page
const openCompetencesSheet = /^(your competences|osaamisesi)( \(\d+\))?$/i;

type User = "mikko" | "petri" | null;

interface Scene {
  name: string;
  user: User;
  /** Opens the state and waits until it is shown, so that no spinner is scanned in its place */
  open: (page: Page) => Promise<void>;
}

// The state of a list is forced at the BFF, so that no test depends on or changes shared data
const answerWith = (status: number, body: unknown) => (route: Route) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const failure = answerWith(500, { title: "Internal Server Error", status: 500 });

const patched = (change: (body: any) => any) => async (route: Route) => {
  const response = await route.fetch();
  await route.fulfill({ response, json: change(await response.json()) });
};

const aWatch = {
  id: "00000000-0000-0000-0000-000000000001",
  skillId: "a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5",
  skillName: "java",
  rating: 4,
  email: "mikko.virtanen@example.com",
  createdAt: "2026-01-01T00:00:00Z",
};

const aRating = {
  employeeId: "00000000-0000-0000-0000-000000000002",
  firstName: "Jari",
  lastName: "Mäkinen",
  skillId: "a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5",
  skillName: "java",
  rating: 4,
  ratedAt: "2026-01-01T00:00:00Z",
};
const update = /( updated |päivitti osaamisen)/i;
const yourWatches = /^(your subscriptions|tilauksesi)/i;

// The account menu shows once the page is interactive, so what is typed or clicked is not lost
async function visit(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole("button", { name: accountMenu })).toBeVisible();
}

const loadFailed = (page: Page) =>
  page.getByRole("main").getByText(/(failed|could not|epäonnistui)/i).filter({ visible: true }).first();

const onPhone = (page: Page) => page.viewportSize()!.width < 768;

async function openCompetences(page: Page) {
  await visit(page, "/competences");
  await expect(page.getByRole("checkbox").first()).toBeVisible();
  // The competences have loaded: beside the catalogue, or counted on the phone's button
  if (onPhone(page)) await expect(page.getByRole("button", { name: /\(\d+\)$/ })).toBeVisible();
  else await expect(page.getByRole("button", { name: deleteSkill }).first()).toBeAttached();
}

async function showCompetences(page: Page) {
  if (onPhone(page)) await page.getByRole("button", { name: openCompetencesSheet }).click();
}

async function chooseJava(page: Page, level: number) {
  await page.getByPlaceholder(addSkill).fill("java");
  await page.getByRole("option", { name: "java", exact: true }).click();
  await page.getByRole("button", { name: rate(level) }).click();
}

// The subscriptions' side panel is folded on a phone until it is opened
async function openSubscriptions(page: Page) {
  if (onPhone(page)) await page.getByRole("button", { name: yourWatches }).click();
}

// A subscriptions list that answers like the service: what was posted is listed afterwards
async function serveSubscriptions(page: Page, start: unknown[] = []) {
  let list = start;
  await page.route("**/api/subscriptions", async (route) => {
    if (route.request().method() === "POST") {
      const created = { ...aWatch, ...route.request().postDataJSON() };
      list = [...list, created];
      return route.fulfill({ status: 201, json: created });
    }
    return route.fulfill({ json: list });
  });
}

async function searchJava(page: Page) {
  await visit(page, "/manager");
  await chooseJava(page, 3);
  await page.getByRole("button", { name: searchEmployees }).click();
  await expect(page.getByRole("button", { name: addToTeam }).first()).toBeVisible();
}

const scenes: Scene[] = [
  {
    name: "home, signed out",
    user: null,
    open: async (page) => {
      await page.goto("/");
      await expect(page.getByRole("button", { name: signInButton }).first()).toBeEnabled();
    },
  },
  {
    name: "sign-in redirect",
    user: null,
    open: async (page) => {
      // Never answered, so the page stays where it is before Keycloak
      await page.route("**/api/auth/sign-in/social", () => {});
      await page.goto("/auth/signin");
      await expect(page.getByRole("heading", { level: 1, name: /^(signing you in|kirjaudutaan sisään)$/i })).toBeVisible();
    },
  },
  {
    name: "sign-in error",
    user: null,
    open: async (page) => {
      await page.goto("/auth/error?error=server_error");
      await expect(page.getByRole("heading", { level: 1, name: /^(sign-in failed|kirjautuminen ei onnistunut)$/i })).toBeVisible();
    },
  },
  {
    name: "home, a manager with updates and a watch",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/competences/recent", answerWith(200, [aRating]));
      await page.route("**/api/subscriptions", answerWith(200, [aWatch]));
      await page.route("**/api/employees/search**", answerWith(200, []));
      await visit(page, "/");
      await expect(page.getByRole("main").getByRole("listitem").filter({ hasText: update })).toBeVisible();
      await expect(page.getByRole("main").getByRole("link", { name: /java.*0 (matches|osumaa)/i })).toBeVisible();
    },
  },
  {
    name: "home, nothing to show",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/competences/recent", answerWith(200, []));
      await page.route("**/api/subscriptions", answerWith(200, []));
      await visit(page, "/");
      await expect(page.getByText(/(no subscriptions yet|ei ole vielä tilauksia)/i)).toBeVisible();
    },
  },
  {
    name: "home, failed",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/competences/recent", failure);
      await page.route("**/api/subscriptions", failure);
      await visit(page, "/");
      await expect(page.getByRole("main").getByRole("alert")).toHaveCount(2, { timeout: 30_000 });
    },
  },
  {
    name: "home, a plain user",
    user: "petri",
    open: async (page) => {
      await page.route("**/api/competences/recent", answerWith(200, [aRating]));
      await visit(page, "/");
      await expect(page.getByRole("main").getByRole("listitem").filter({ hasText: update })).toBeVisible();
      await expect(page.getByRole("heading", { name: yourWatches })).toHaveCount(0);
    },
  },
  { name: "my skills", user: "mikko", open: openCompetences },
  {
    // The top bar's user menu at 1280 px, the bottom bar's sheet on a phone
    name: "my skills, account menu open",
    user: "mikko",
    open: async (page) => {
      await openCompetences(page);
      await page.getByRole("button", { name: accountMenu }).click();
      await expect(page.getByRole("button", { name: "English" })).toBeVisible();
    },
  },
  {
    name: "my skills, a skill picked and the save dialog open",
    user: "mikko",
    open: async (page) => {
      await openCompetences(page);
      const card = page.getByRole("group").filter({ has: page.getByRole("checkbox") }).first();
      await card.getByRole("checkbox").click();
      await card.getByRole("button", { name: rate(3) }).click();
      await page.getByRole("button", { name: saveProfile }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
    },
  },
  {
    // At 1280 px the panel is on the page; on a phone it is a sheet over it
    name: "my skills, your competences",
    user: "mikko",
    open: async (page) => {
      await openCompetences(page);
      await showCompetences(page);
      await expect(page.getByRole("button", { name: deleteSkill }).first()).toBeVisible();
    },
  },
  {
    name: "my skills, delete asked",
    user: "mikko",
    open: async (page) => {
      await openCompetences(page);
      await showCompetences(page);
      await page.getByRole("button", { name: deleteSkill }).first().click();
      await expect(page.getByRole("button", { name: confirmDelete })).toBeVisible();
    },
  },
  {
    name: "my skills, empty",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/competences/me", patched((profile) => ({ ...profile, competences: [] })));
      await page.route("**/api/skills?**", patched((found) => ({ ...found, skills: [], totalElements: 0, totalPages: 0 })));
      await visit(page, "/competences");
      // The catalogue has answered, so that no spinner is scanned in its place
      await expect(page.getByText(/(no skills found|osaamisia ei löytynyt)/i).filter({ visible: true })).toBeVisible();
      await expect(page.getByRole("checkbox")).toHaveCount(0);
      await showCompetences(page);
      await expect(page.getByText(/(no skills saved yet|et ole vielä tallentanut)/i).filter({ visible: true })).toBeVisible();
    },
  },
  {
    name: "my skills, failed",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/competences/me", failure);
      await page.route("**/api/skills?**", failure);
      await page.goto("/competences");
      await expect(loadFailed(page)).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "profile",
    user: "mikko",
    open: async (page) => {
      await visit(page, "/profile");
      await expect(page.getByRole("heading", { level: 1, name: "Mikko Virtanen" })).toBeVisible();
      await expect(page.getByRole("main").getByRole("img", { name: /^\d\/5 / }).first()).toBeVisible();
    },
  },
  {
    name: "profile, no skills saved",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/competences/me", patched((profile) => ({ ...profile, competences: [] })));
      await visit(page, "/profile");
      await expect(page.getByText(/(no skills saved yet|et ole vielä tallentanut)/i)).toBeVisible();
    },
  },
  {
    name: "profile, no employee record yet",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/employees/me", patched((own) => ({ ...own, employee: null })));
      await page.route("**/api/competences/me", patched((profile) => ({ ...profile, employee: null, competences: [] })));
      await visit(page, "/profile");
      await expect(page.getByRole("heading", { level: 1, name: "Mikko Virtanen" })).toBeVisible();
      await expect(page.getByText(/(no skills saved yet|et ole vielä tallentanut)/i)).toBeVisible();
    },
  },
  {
    name: "profile, failed",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/employees/me", failure);
      await page.goto("/profile");
      await expect(page.getByRole("button", { name: /^(try again|yritä uudelleen)$/i })).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "find talent, before a search",
    user: "mikko",
    open: async (page) => {
      await visit(page, "/manager");
      await expect(page.getByRole("button", { name: searchEmployees })).toBeVisible();
    },
  },
  {
    name: "find talent, results and team",
    user: "mikko",
    open: async (page) => {
      await searchJava(page);
      await page.getByRole("button", { name: addToTeam }).first().click();
      await expect(page.getByRole("button", { name: openTeam })).toContainText("1");
    },
  },
  {
    name: "find talent, team open",
    user: "mikko",
    open: async (page) => {
      await searchJava(page);
      await page.getByRole("button", { name: addToTeam }).first().click();
      await page.getByRole("button", { name: openTeam }).click();
      await expect(page.getByRole("article")).toBeVisible();
    },
  },
  {
    name: "find talent, nobody found",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/employees/search**", answerWith(200, []));
      await visit(page, "/manager");
      await chooseJava(page, 5);
      await page.getByRole("button", { name: searchEmployees }).click();
      await expect(page.getByRole("button", { name: addToTeam })).toHaveCount(0);
      await page.waitForLoadState("networkidle");
    },
  },
  {
    name: "find talent, failed",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/employees/search**", failure);
      await visit(page, "/manager");
      await chooseJava(page, 3);
      await page.getByRole("button", { name: searchEmployees }).click();
      await expect(loadFailed(page)).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "find talent, with a subscription",
    user: "mikko",
    open: async (page) => {
      await serveSubscriptions(page, [aWatch]);
      await visit(page, "/manager");
      await openSubscriptions(page);
      await expect(page.getByRole("list", { name: yourWatches }).getByRole("button", { name: /^java/i })).toBeVisible();
    },
  },
  {
    name: "find talent, a subscription picked",
    user: "mikko",
    open: async (page) => {
      await serveSubscriptions(page, [aWatch]);
      await visit(page, "/manager");
      await openSubscriptions(page);
      await page.getByRole("list", { name: yourWatches }).getByRole("button", { name: /^java/i }).click();
      await expect(page.getByRole("button", { name: addToTeam }).first()).toBeVisible();
      // The conditions are folded on a phone, so the results' header says it
      await expect(page.getByText(subscribedSearch)).toBeVisible();
    },
  },
  {
    name: "find talent, subscribed",
    user: "mikko",
    open: async (page) => {
      await serveSubscriptions(page);
      await visit(page, "/manager");
      await chooseJava(page, 4);
      await page.getByRole("button", { name: subscribeSearch }).click();
      await expect(page.getByRole("status").filter({ hasText: subscriptionAdded })).toBeVisible();
      await expect(page.getByRole("button", { name: subscribedButton })).toBeVisible();
    },
  },
  {
    name: "find talent, subscribing failed",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/subscriptions", (route) =>
        route.request().method() === "POST" ? failure(route) : answerWith(200, [])(route)
      );
      await visit(page, "/manager");
      await chooseJava(page, 4);
      await page.getByRole("button", { name: subscribeSearch }).click();
      await expect(page.getByRole("status").filter({ hasText: addFailed })).toBeVisible();
    },
  },
  {
    name: "find talent, no subscriptions",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/subscriptions", answerWith(200, []));
      await visit(page, "/manager");
      await openSubscriptions(page);
      await expect(page.getByText(noSubscriptions)).toBeVisible();
    },
  },
  {
    name: "find talent, loading the subscriptions",
    user: "mikko",
    open: async (page) => {
      // Never answered, so the page stays loading
      await page.route("**/api/subscriptions", () => {});
      await visit(page, "/manager");
      await openSubscriptions(page);
      await expect(page.getByText(loadingSubscriptions)).toBeVisible();
    },
  },
  {
    name: "find talent, subscriptions failed",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/subscriptions", failure);
      await visit(page, "/manager");
      await openSubscriptions(page);
      await expect(loadFailed(page)).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "subscriptions, with a watch",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/subscriptions", answerWith(200, [aWatch]));
      await visit(page, "/subscriptions");
      await expect(page.getByRole("article")).toBeVisible();
    },
  },
  {
    name: "subscriptions, empty",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/subscriptions", answerWith(200, []));
      await visit(page, "/subscriptions");
      await expect(page.getByText(/(wire is quiet|linja on hiljainen)/i)).toBeVisible();
    },
  },
  {
    name: "subscriptions, choosing a skill",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/subscriptions", answerWith(200, []));
      await visit(page, "/subscriptions");
      await page.getByPlaceholder(skillCombo).fill("java");
      await expect(page.getByRole("option").first()).toBeVisible();
    },
  },
  {
    name: "subscriptions, failed",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/subscriptions", failure);
      await visit(page, "/subscriptions");
      await expect(loadFailed(page)).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "sign-in unavailable",
    user: "mikko",
    open: async (page) => {
      await page.goto("/auth/unavailable");
      await expect(page.getByRole("heading", { level: 1, name: /^(service not responding|palvelu ei vastaa)$/i })).toBeVisible();
    },
  },
  {
    name: "no such page",
    user: "mikko",
    open: async (page) => {
      await page.goto("/no-such-page");
      await expect(page.getByRole("heading", { level: 1, name: /^(page not found|sivua ei löydy)$/i })).toBeVisible();
    },
  },
];

const signedInScenes = (user: User) => scenes.filter((scene) => scene.user === user);

for (const user of [null, "mikko", "petri"] as User[]) {
  test.describe(`gate, ${user ?? "signed out"}`, () => {
    // axe reads the DOM and computed styles, which hardly differ between engines, and one
    // browser keeps the run in the cluster short
    test.skip(({ browserName }) => browserName !== "chromium", "scanned in Chromium only");
    if (user) test.use({ storageState: authFile(user) });
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
    });

    for (const scene of signedInScenes(user)) {
      for (const width of [375, 1280]) {
        test(`${scene.name} passes the axe scan at ${width} px`, async ({ page }) => {
          await page.setViewportSize({ width, height: 800 });
          await scene.open(page);

          const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
          expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
          // axe does not report a button inside a link, which gives one control two tab stops
          await expect(page.locator("a button, button a, a a, button button")).toHaveCount(0);
        });
      }

      test(`${scene.name} reflows at 320 px`, async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 800 });
        await scene.open(page);

        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      });
    }
  });
}

// The focused element must be in sight: not entirely under the save bar or another layer.
// Polled, as a browser may still be scrolling to it.
async function expectFocusInSight(page: Page) {
  const hidden = () =>
    page.evaluate(() => {
      const focused = document.activeElement as HTMLElement | null;
      // Also skipped: the overlay `next dev` adds on a local preview, which no built app has
      if (!focused || focused === document.body || focused.localName === "nextjs-portal") return null;
      const box = focused.getBoundingClientRect();
      const points = [0.5, 0.05, 0.95].flatMap((x) =>
        [0.5, 0.1, 0.9].map((y) => [box.left + box.width * x, box.top + box.height * y]),
      );
      const seen = points.some(([x, y]) => {
        const top = document.elementFromPoint(x, y);
        return !!top && (focused === top || focused.contains(top) || !!focused.closest("label")?.contains(top));
      });
      if (seen && getComputedStyle(focused).opacity !== "0") return null;
      return `${focused.outerHTML.slice(0, 100)} at ${Math.round(box.top)} of ${window.innerHeight}`;
    });
  await expect.poll(hidden, { message: "the focused element is in sight", timeout: 3_000 }).toBeNull();
}

/** Presses Tab, or Shift+Tab, until `target` has focus, checking every element focused on the way */
async function tabTo(page: Page, target: Locator, key: "Tab" | "Shift+Tab" = "Tab") {
  await expect(target.first()).toBeAttached();
  for (let presses = 0; presses < 300; presses++) {
    await page.keyboard.press(key);
    await expectFocusInSight(page);
    if (await target.and(page.locator(":focus")).count()) return;
  }
  throw new Error(`${key} never reached ${target}`);
}

// Each browser project writes data of its own, on a user whose data no other test compares
const own = (skills: Record<string, string>) => skills[test.info().project.name];
const keyboardCompetence = { chromium: "heroku", firefox: "digitalocean", webkit: "conflict resolution" };
const keyboardWatch = { chromium: "lean", firefox: "safe", webkit: "time management" };

async function removeKeyboardData(page: Page) {
  const profile = await (await page.request.get("/api/competences/me")).json();
  for (const competence of profile.competences.filter((c: any) => c.skillName === own(keyboardCompetence))) {
    await page.request.delete(`/api/competences/me/${competence.id}`);
  }
  const watches = await (await page.request.get("/api/subscriptions")).json();
  for (const watch of watches.filter((w: any) => w.skillName === own(keyboardWatch))) {
    await page.request.delete(`/api/subscriptions/${watch.id}`);
  }
}

test.describe("keyboard only, as anna", () => {
  test.use({ storageState: authFile("anna") });
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await removeKeyboardData(page);
  });
  test.afterEach(async ({ page }) => {
    await removeKeyboardData(page);
  });

  test("skip past the navigation to the content", async ({ page }) => {
    await visit(page, "/competences");

    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: skipToContent })).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page.getByRole("main")).toBeFocused();
  });

  test("rate, save, re-rate and delete a skill", async ({ page }) => {
    const skill = own(keyboardCompetence);
    await openCompetences(page);
    // A screen reader announces what is written into a live region that was already there, so this
    // one is held before the save and the notice must land in it. The save bar is the other one.
    const announced = (await page.getByRole("main").getByRole("status").first().elementHandle())!;

    // Down the whole list and back: both directions scroll controls in from an edge
    await tabTo(page, page.getByRole("checkbox").last());
    await tabTo(page, page.getByRole("link", { name: "Osaan" }), "Shift+Tab");

    await tabTo(page, page.getByPlaceholder(searchSkills));
    await page.keyboard.type(skill);
    const card = page.getByRole("group", { name: skill, exact: true });
    // Wait for the list to have narrowed, as a user would: Firefox crashes on a Tab during it
    await expect(page.getByRole("group").filter({ has: page.getByRole("checkbox") })).toHaveCount(1);
    await tabTo(page, card.getByRole("checkbox"));
    await page.keyboard.press("Space");
    await tabTo(page, card.getByRole("button", { name: rate(3) }));
    await page.keyboard.press("Enter");
    const save = page.getByRole("button", { name: saveProfile });
    await tabTo(page, save);
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    // Gone from the DOM, not only hidden: the page hears of the close a frame later
    await expect(page.locator("dialog")).toHaveCount(0);
    await expect(save).toBeFocused();
    await page.keyboard.press("Enter");
    await tabTo(page, dialog.getByRole("button", { name: saveProfile }));
    await page.keyboard.press("Enter");
    await expect.poll(() => announced.textContent()).toMatch(profileSaved);

    const row = page.getByRole("listitem").filter({ has: page.getByText(skill, { exact: true }) });
    // Backwards: the save button that had focus is gone, and WebKit does not wrap round from the end
    const advancedLevel = row.getByRole("button", { name: /^(advanced|edistynyt)$/i });
    await tabTo(page, advancedLevel, "Shift+Tab");
    await page.keyboard.press("Enter");
    await expect(row.getByText(/^(advanced|edistynyt)$/i)).toBeVisible();
    // The row has moved to its new place, with the focus
    await expect(advancedLevel).toBeFocused();
    await expectFocusInSight(page);
    await tabTo(page, row.getByRole("button", { name: deleteSkill }));
    await page.keyboard.press("Enter");
    // Focus moves into the confirm row, rather than falling to the page
    await expect(page.getByRole("button", { name: cancel })).toBeFocused();
    await tabTo(page, page.getByRole("button", { name: confirmDelete }));
    await page.keyboard.press("Enter");
    await expect(row).toHaveCount(0);
    // Focus goes on to what is left, rather than falling to the page
    await expect(page.locator("body")).not.toBeFocused();
  });

  test("find an employee by skill and add them to the team", async ({ page }) => {
    await openCompetences(page);
    await tabTo(page, page.getByRole("banner").getByRole("link", { name: findTalent }));
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/manager$/);

    await tabTo(page, page.getByPlaceholder(addSkill));
    await page.keyboard.type("java");
    await expect(page.getByRole("option", { name: "java", exact: true })).toBeVisible();
    // The catalogue also has javascript: arrow down until java itself is the active option
    const java = page.locator('[role="option"][aria-selected="true"]').filter({ hasText: /^java$/i });
    for (let presses = 0; presses < 5 && (await java.count()) === 0; presses++) {
      await page.keyboard.press("ArrowDown");
    }
    await page.keyboard.press("Enter");
    // The chosen skill is a condition now, with its level in focus
    await tabTo(page, page.getByRole("button", { name: rate(4) }));
    await page.keyboard.press("Space");
    await tabTo(page, page.getByRole("button", { name: searchEmployees }));
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: addToTeam }).first()).toBeVisible();
    await tabTo(page, page.getByRole("button", { name: addToTeam }).first());
    await page.keyboard.press("Enter");
    await tabTo(page, page.getByRole("button", { name: openTeam }));
    await page.keyboard.press("Enter");
    await expect(page.getByRole("article")).toBeVisible();
  });

  test("subscribe to a search from Find talent and remove it", async ({ page }) => {
    const skill = own(keyboardWatch);
    await visit(page, "/manager");

    await tabTo(page, page.getByPlaceholder(addSkill));
    await page.keyboard.type(skill);
    await expect(page.getByRole("option", { name: skill })).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await tabTo(page, page.getByRole("button", { name: rate(4) }));
    await page.keyboard.press("Enter");
    const subscribe = page.getByRole("button", { name: subscribeSearch });
    await tabTo(page, subscribe);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: subscriptionAdded })).toBeVisible();
    // The button turns into "Subscribed" and keeps the focus
    await expect(page.getByRole("button", { name: subscribedButton })).toBeFocused();
    const watches = page.getByRole("list", { name: yourWatches });
    await expect(watches.getByRole("button", { name: new RegExp(`^${skill}`, "i") })).toBeVisible();

    const remove = watches.getByRole("button", { name: new RegExp(`${removeSubscription.source}: ${skill}`, "i") });
    await tabTo(page, remove);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: subscriptionRemoved })).toBeVisible();
    await expect(remove).toHaveCount(0);
    // Focus goes on to what is left, rather than falling to the page
    await expect(page.locator("body")).not.toBeFocused();
  });

  test("open and close a watch", async ({ page }) => {
    const skill = own(keyboardWatch);
    await visit(page, "/subscriptions");

    await tabTo(page, page.getByPlaceholder(skillCombo));
    await page.keyboard.type(skill);
    await expect(page.getByRole("option", { name: skill })).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await tabTo(page, page.getByRole("button", { name: rate(4) }));
    await page.keyboard.press("Enter");
    await tabTo(page, page.getByRole("button", { name: openWatch }));
    await page.keyboard.press("Enter");
    const watch = page.getByRole("article").filter({ has: page.getByRole("heading", { name: skill, exact: true }) });
    await expect(watch).toBeVisible();

    await tabTo(page, watch.getByRole("button", { name: closeWatch }));
    await page.keyboard.press("Enter");
    await expect(watch).toHaveCount(0);
  });
});

test.describe("keyboard only, signing out", () => {
  // A session of its own in each test: signing out ends it
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signIn(page, "anna");
  });

  const signedOut = (page: Page) =>
    expect(page.getByRole("button", { name: signInButton }).first()).toBeVisible({ timeout: 30_000 });

  test("change the language and sign out from the user menu", async ({ page }) => {
    await tabTo(page, page.getByRole("button", { name: userMenu }));
    await page.keyboard.press("Enter");
    await tabTo(page, page.getByRole("button", { name: "English" }));
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await tabTo(page, page.getByRole("button", { name: signOut }));
    await page.keyboard.press("Enter");

    await signedOut(page);
  });

  test("follow every link of the phone navigation and sign out", async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width: 375, height: 800 });
    const menu = page.getByRole("button", { name: phoneMenu });
    const sheet = page.getByRole("dialog");
    // What loads above the focused control would push it out of view
    const reload = () => page.reload({ waitUntil: "networkidle" });

    await reload();
    await tabTo(page, menu);
    await page.keyboard.press("Enter");
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(menu).toBeFocused();

    for (const [name, url] of [
      [findTalent, /\/manager$/],
      [subscriptions, /\/subscriptions$/],
      [home, /\/$/],
      [mySkills, /\/competences$/],
    ] as const) {
      // Each link from a freshly loaded page, so that Tab starts at its top
      await reload();
      await tabTo(page, menu);
      await page.keyboard.press("Enter");
      await tabTo(page, sheet.getByRole("link", { name }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(url);
      await expect(sheet).toHaveCount(0);
    }

    await reload();
    await tabTo(page, menu);
    await page.keyboard.press("Enter");
    await tabTo(page, sheet.getByRole("button", { name: signOut }));
    await page.keyboard.press("Enter");

    await signedOut(page);
  });
});
