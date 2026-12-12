# Iteration 12 — Admin UI design and accessibility

Goal: the admin UI's shell and pages have a layout the PO chose from built
alternatives, the admin UI meets WCAG 2.2 AA and a test fails when it
stops meeting it, it has only the pages it uses, and the project
review's SHOULD findings are addressed.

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
  standing design intent; a task found in design written in the PR that
  found it; no shared component library.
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
- **DW-6:** User UI session changes clear private state, Keycloak logout
  targets the right session, and a pending save preserves unsaved selections.
- **DW-7:** Manager search and subscription lookups stay bounded at larger
  result sizes. Concurrent ratings and skill deletion leave consistent
  records and notification transitions.
- **DW-8:** Kubernetes apply metadata omits secret values, Keycloak admin
  bootstrap recovers from partial completion, and staging uses supplied
  image pull credentials.
- **DW-9:** Release promotion retries safely, approval can verify a
  passing run for its candidate, and cluster verification reports
  incomplete restoration.
- **DW-10:** The memory budget and scheduled scans account for staging's
  pinned release, and staging and gateway logs appear in trace output.
- **DW-11:** Service contract tests catch response schema violations and
  the notification e2e test identifies messages from its own run.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-12/01-remove-employees-page.md) | Remove the employees page | needs-refinement |
| [02](iteration-12/02-admin-ui-preview.md) | The admin UI on `make preview` | needs-refinement |
| [03](iteration-12/03-visual-identity.md) | Visual identity and an accessible theme | needs-refinement |
| [04](iteration-12/04-accessibility-gate.md) | An accessibility gate | needs-refinement |
| [05](iteration-12/05-app-shell.md) | App shell | needs-refinement |
| [06](iteration-12/06-skills.md) | Skills | needs-refinement |
| [07](iteration-12/07-sign-in-error-and-not-found-pages.md) | Sign-in failure, error and not-found pages | needs-refinement |
| [08](iteration-12/08-private-ui-state.md) | Reset private UI state when the session changes | needs-refinement |
| [09](iteration-12/09-session-scoped-keycloak-logout.md) | Keep Keycloak logout scoped to the browser session | needs-refinement |
| [10](iteration-12/10-secret-apply-metadata.md) | Keep secret values out of Kubernetes apply metadata | needs-refinement |
| [11](iteration-12/11-pending-competence-save.md) | Preserve unsaved competence selections during a save | needs-refinement |
| [12](iteration-12/12-bounded-manager-search.md) | Bound manager employee searches | needs-refinement |
| [13](iteration-12/13-atomic-rating-transitions.md) | Publish ratings from committed transitions | needs-refinement |
| [14](iteration-12/14-subscription-catalog-lookups.md) | Batch subscription catalog lookups and reconcile deleted skills | needs-refinement |
| [15](iteration-12/15-resumable-keycloak-admin.md) | Make Keycloak admin bootstrap resumable | needs-refinement |
| [16](iteration-12/16-retryable-release-promotion.md) | Make release promotion retries safe | needs-refinement |
| [17](iteration-12/17-candidate-test-evidence.md) | Verify completed tests for the release candidate | needs-refinement |
| [18](iteration-12/18-cluster-verification-restore.md) | Fail cluster verification when restoration is incomplete | needs-refinement |
| [19](iteration-12/19-staging-release-memory.md) | Count the selected staging release in the memory budget | needs-refinement |
| [20](iteration-12/20-staging-image-pull-credentials.md) | Provision staging image pull credentials | needs-refinement |
| [21](iteration-12/21-staging-and-gateway-trace-logs.md) | Include staging and gateway logs in traces | needs-refinement |
| [22](iteration-12/22-staging-image-rescans.md) | Rescan pinned staging images | needs-refinement |
| [23](iteration-12/23-openapi-response-validation.md) | Verify OpenAPI response constraints in service tests | needs-refinement |
| [24](iteration-12/24-correlated-notification-e2e.md) | Verify notifications from the current e2e run | needs-refinement |

The design tasks run in order. Task 01 comes first, so the shell is designed for
the one page the admin UI has. Tasks 01 and 02 touch no file of each other
and can run alongside. Tasks found during design go in the PR that found
them. The review tasks can be refined alongside the design tasks.
