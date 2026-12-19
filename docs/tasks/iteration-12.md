# Iteration 12 — Admin UI design and accessibility

Goal: the admin UI's shell and pages have a layout the PO chose from built
alternatives, the admin UI meets WCAG 2.2 AA and a test fails when it
stops meeting it, it has only the pages it uses, and the project
review's SHOULD findings are fixed or dropped with a reason.

The admin UI serves one page, Skills, where an admin adds, finds and
deletes catalogue skills. Its look is MUI's defaults with a theme from
`src/theme.ts`, and nothing tests its accessibility. Measured on
2026-12-12:

- The navigation's focus ring (`secondary.main`, `#f9a825`) is 1.97:1
  against the white drawer. A focus indicator needs 3:1.
- The outlined text field's border (MUI's `rgba(0, 0, 0, 0.23)`) is
  1.74:1 against white, and it is the only thing that marks the field.
- The navigation is a permanent 260 px drawer at every width, so at a
  phone's 375 px the page has about 115 px left, and nothing reflows at
  320 px.
- There is no skip link, the brand "Osaan Admin" appears twice (top bar
  and drawer), and the Skills page renders an empty subtitle.
- `/employees` is a navigation link to a page that says only that the
  view is not ready.

## Decided before refinement

The PO set the scope on 2026-12-12: "The scope of the iteration is the
same as with iteration 11 (visual identity, app shell, accessibility
etc.), but for Osaan Admin UI. This UI has only one page (skills) so the
layout design touches less pages but should be made either way. Also, one
task for removing "employees" page that is not used for anything."

- **[Iteration 11](iteration-11.md#decided-before-refinement)'s decisions
  bind this one**: WCAG 2.2 AA as the minimum, proven by tests; every page
  a design task run by its `design-task` skill; `docs/design.md` as the
  standing design intent; no shared component library.
- **No profile page.** The shell's user menu shows the admin's name. PO,
  2026-12-12: "No page, name in menu".
- **Previewing the admin UI is a task of its own here**, and iteration
  11's `make preview` stays as refined. PO, 2026-12-12: "Own task in
  iteration 12".
- **This iteration starts after iteration 11's tasks 01 and 02**: it needs
  the `design-task` skill, `make preview` and `docs/design.md`, and the
  identity task decides how the admin UI relates to osaan-ui's chosen
  identity.
- **The project review's 18 SHOULD findings belong in iteration 12.**
  Findings that fit one small implementation PR may share a task.

## Done when

- **DW-1:** The admin UI has no employees page: no route, link or text of
  it, and `/employees` shows the 404 page like any unknown address.
- **DW-2:** `make preview` can serve the admin UI from the worktree, where
  `anna` signs in through the Compose Keycloak and manages skills.
- **DW-3:** Every colour pair the admin UI's theme declares meets WCAG 2.2
  AA contrast, a test fails when one stops meeting it, and no component
  uses a colour outside the theme. Motion stops for a user who asks for
  less.
- **DW-4:** An axe scan of every admin UI page and state, as `anna` and as
  `liisa`, at both widths, a keyboard-only run through the skill flows and
  a reflow check at 320 px pass in the `osaan-admin-ui-e2e` Testkube
  workflow.
- **DW-5:** The app shell, the Skills page, and the sign-in failure,
  error and not-found pages are each built to a direction the PO chose,
  and work at both widths.
- **DW-6:** My skills' save dialog cannot be closed while it saves, so a
  save never clears edits made after it started.
- **DW-7:** The Keycloak admin bootstrap completes after a run that
  stopped partway, and a fresh cluster pulls staging's images with the
  supplied Docker Hub credentials.
- **DW-8:** `make cluster-verify` fails when it cannot put dev back, and
  keeps the images a workload still runs.
- **DW-9:** `make trace NS=osaan-staging` shows staging's and the
  gateway's log lines beside the spans.
- **DW-10:** The services' contract tests reject a response with a null,
  a number or a format their spec does not allow, and the notification
  e2e test checks the mail its own run caused.
- **DW-11:** Both UIs declare a Baseline target, and their lint fails on a
  feature beyond it. A Modern Web Guidance pass over both UIs left every
  finding a task or a dropped reason.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-12/01-remove-employees-page.md) | Remove the employees page | done |
| [02](iteration-12/02-admin-ui-preview.md) | The admin UI on `make preview` | done |
| [03](iteration-12/03-visual-identity.md) | Visual identity and an accessible theme | done |
| [04](iteration-12/04-accessibility-gate.md) | An accessibility gate | done |
| [05](iteration-12/05-app-shell.md) | App shell | done |
| [06](iteration-12/06-skills.md) | Skills | done |
| [07](iteration-12/07-sign-in-error-and-not-found-pages.md) | Sign-in failure, error and not-found pages | done |
| [08](iteration-12/08-private-ui-state.md) | Reset private UI state when the session changes | dropped |
| [09](iteration-12/09-session-scoped-keycloak-logout.md) | Keep Keycloak logout scoped to the browser session | dropped |
| [10](iteration-12/10-secret-apply-metadata.md) | Keep secret values out of Kubernetes apply metadata | dropped |
| [11](iteration-12/11-pending-competence-save.md) | Keep the save dialog open while it saves | done |
| [12](iteration-12/12-bounded-manager-search.md) | Bound manager employee searches | dropped |
| [13](iteration-12/13-atomic-rating-transitions.md) | Publish ratings from committed transitions | dropped |
| [14](iteration-12/14-subscription-catalog-lookups.md) | Batch subscription catalog lookups and reconcile deleted skills | dropped |
| [15](iteration-12/15-resumable-keycloak-admin.md) | Make Keycloak admin bootstrap resumable | done |
| [16](iteration-12/16-retryable-release-promotion.md) | Make release promotion retries safe | dropped |
| [17](iteration-12/17-candidate-test-evidence.md) | Verify completed tests for the release candidate | dropped |
| [18](iteration-12/18-cluster-verification-restore.md) | Fail cluster verification when restoration is incomplete | done |
| [19](iteration-12/19-staging-release-memory.md) | Count the selected staging release in the memory budget | dropped |
| [20](iteration-12/20-staging-image-pull-credentials.md) | Provision staging image pull credentials | done |
| [21](iteration-12/21-staging-and-gateway-trace-logs.md) | Include staging and gateway logs in traces | done |
| [22](iteration-12/22-staging-image-rescans.md) | Rescan pinned staging images | dropped |
| [23](iteration-12/23-openapi-response-validation.md) | Verify OpenAPI response constraints in service tests | done |
| [24](iteration-12/24-correlated-notification-e2e.md) | Verify notifications from the current e2e run | done |
| [25](iteration-12/25-modern-web-guidance-trial.md) | A trial of Chrome's Modern Web Guidance | in-progress |
| [26](iteration-12/26-sorted-copies.md) | Sort competences with toSorted | needs-refinement |
| [27](iteration-12/27-dynamic-viewport-units.md) | Dynamic viewport units in both UIs | needs-refinement |
| [28](iteration-12/28-non-dismissible-modal.md) | Keep a non-dismissible dialog open on repeated Escape | needs-refinement |
| [29](iteration-12/29-scroll-behind-modal.md) | Contain scrolling inside an open modal | needs-refinement |

The design tasks run in order from 01 to 07. Task 01 comes first, so the
shell is designed for the one page the admin UI has. Tasks 01 and 02 touch
no file of each other and can run alongside.

The review tasks 11, 15, 18, 20, 21, 23 and 24 touch none of the design
tasks' files and can run alongside them; task 11 goes into iteration 11
task 06's new dialog if that has landed first. The review's other ten
findings are dropped, each file says why: the PO approved the verdicts
on 2026-12-12 ("Approve all").
