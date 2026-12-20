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
| [25](iteration-12/25-modern-web-guidance-trial.md) | A trial of Chrome's Modern Web Guidance | done |
| [26](iteration-12/26-sorted-copies.md) | Sort competences with toSorted | done |
| [27](iteration-12/27-dynamic-viewport-units.md) | Dynamic viewport units in both UIs | done |
| [28](iteration-12/28-non-dismissible-modal.md) | Keep a non-dismissible dialog open on repeated Escape | done |
| [29](iteration-12/29-scroll-behind-modal.md) | Stop the page scrolling behind an open modal | done |

The design tasks run in order from 01 to 07. Task 01 comes first, so the
shell is designed for the one page the admin UI has. Tasks 01 and 02 touch
no file of each other and can run alongside.

The review tasks 11, 15, 18, 20, 21, 23 and 24 touch none of the design
tasks' files and can run alongside them; task 11 goes into iteration 11
task 06's new dialog if that has landed first. The review's other ten
findings are dropped, each file says why: the PO approved the verdicts
on 2026-12-12 ("Approve all").

## Closing notes

The `Done when` criteria were checked on `dev` at `fcdead22` (task 29's
merge, whose Build succeeded) on 2026-12-20, against the running cluster.
`make cluster-status` passed: every ArgoCD Application Synced and Healthy,
and dev's four services, `osaan-admin-ui`, `osaan-admin-backend` and `osaan-ui`
running the tags `osaan-dev-images` records (`osaan-ui` `fcdead22`,
`osaan-admin-ui` `6ee2e71`, the services `0587e2d`). `dev` has moved on to
`019580da`, iteration 13's refinement, which builds no image. The
`osaan-admin-ui-e2e` (execution 38) and `osaan-ui-e2e` (execution 58)
workflows ran after the `osaan-ui` pod started and passed. `make verify`
was not run again at this commit; every task PR passed `verify-passed`
before it merged. Build run 50603133078, for iteration 10 task 11's merge,
failed in "Report vulnerable dependencies" on Maven Central
(`maven-central-download`); its image jobs passed.

- **Seen running in `osaan-admin-ui-e2e` (21 of 21 passed, none skipped):**
  - DW-3: the test that nothing animates while a skill is deleted with
    reduced motion.
  - DW-4: the axe scan of the 13 scenes (Skills in seven states, the user
    menu and the navigation drawer open, the two not-found pages, sign-in
    failed, session check failed) at 1280 and 375 px with the 320 px reflow
    check, as `anna` and `liisa`; the keyboard-only skill flow, the 375 px
    shell run and the `liisa` sign-out run.
  - DW-5: the shell, Skills and status pages work at both widths (the same
    scans).
- **Seen running in `osaan-ui-e2e` (189 passed, 206 skipped, 1 flaky):**
  - DW-6: the save dialog held open through three presses of Escape while
    the save is pending (task 28), Chromium only.
  - DW-10: the notification tests of task 24 are in this workflow.
  - DW-11: the phone menu not letting the page scroll behind it (task 29).
  - The log prints dots, not names, so I saw that the workflow passed, not
    each of these tests; the Escape test is the only one it names, because
    it was flaky (below).
- **Shown by a task's PR only:**
  - DW-1: no word `employee` is left in the admin UI's frontend `src`, locale
    files included (a grep, at this commit); `/employees` falls to the 404 page in `App.test.tsx`
    (task 01); no e2e test requests it, the scan visits `/no-such-page`.
  - DW-2: `make preview APP=osaan-admin-ui` served the admin UI, `anna`
    signed in and added a skill (task 02), and the later design tasks used
    it. No workflow runs it.
  - DW-3: the colour-pair test failing below AA, and the test that fails on
    a colour outside the theme (task 03).
  - DW-5: each direction is quoted from the PO in tasks 03, 05, 06 and 07.
  - DW-6: the page tests that the backdrop and the close button do nothing
    while it saves (task 11, jsdom).
  - DW-7: the Keycloak bootstrap resuming after both interruptions, on
    two disposable Keycloak 26.8.2 instances (task 15), and staging's pods
    pulling from a password-protected mirror before and after a rotation,
    on a disposable k3d (task 20). Dev's `keycloak-realm-sync` Job is
    Complete; I did not see what state it started from. Staging itself still runs `v2026.12.2`, and
    `staging-smoke` last ran on 2026-12-12.
  - DW-8: `make cluster-verify` failing when dev is not restored and
    keeping live images, in `cluster-verify.test.mjs` fixtures (task 18).
    Its success path ran in several later tasks' `make cluster-verify`.
  - DW-9: `make trace NS=osaan-staging` showing gateway and app log lines,
    on a disposable k3d (task 21). Today Jaeger holds no staging trace, so
    I saw none.
  - DW-10: the contract matcher rejecting a null, a number and a format, and
    `GET /v1/competences` answering `"employee": null` (task 23, Java tests).
  - DW-11: `npm run lint` failing on planted features in both UIs and
    passing without them, and the `legacy-scan` pass (task 25); the
    `toSorted()` change (task 26); Safari in the iOS Simulator for tasks 27
    and 29.
- **No criterion's wording changed** at close-out.

Dropped or not taken up:

- Tasks 08, 09, 10, 12, 13, 14, 16, 17, 19 and 22, the review's other ten
  SHOULD findings, are dropped, each for the reason in its file. The PO
  approved them on 2026-12-12 ("Approve all").
- Task 25's F6 to F8, dropped by the PO on 2026-12-19: the modal's `h2`
  (the page under the dialog is not read), Enter without `isComposing`
  (no IME users) and the phone menu as a `<dialog>` (a sheet that blocks
  the page).

The findings the tasks left:

- Task 29's Safari check could not tell the rule from no rule: the page
  stayed put in the iOS Simulator with it and without it. Chromium is where
  the rule has an effect, and its e2e test fails without it. Dropped: there
  is nothing a Safari test could add.
- Task 29's rule on a browser with classic scrollbars (Windows, Linux, macOS
  with "always show") may shift the page behind the backdrop by a scrollbar's
  width. It was not run: the PO's Chrome draws overlay scrollbars. Dropped:
  the shift is cosmetic, behind a blurred backdrop, and `scrollbar-gutter`
  is beyond the Baseline target.
- Task 29's e2e test opens the phone menu, not `Modal`. Dropped: both match
  `dialog:modal`, the rule's one selector.
- The save dialog's Escape test (task 28) failed on its first attempt in
  `osaan-ui-e2e` 56 and 58 with "open after Escape #1", and passed on the
  retry; execution 57 was clean. It may be the test, not the dialog: it
  presses Escape once the save request started, which may be before React
  renders the dialog as not dismissible (not checked). Recorded in
  `docs/common-failures.md`, cause not confirmed. Taken by the PO,
  2026-12-20, as a task of [iteration 13](iteration-13.md): refinement finds
  the cause.
- Task 07 left the admin UI's `index.html` `<title>` ("Osaan Admin UI"),
  which a user without the ADMIN role sees in the tab, though the pages hide
  the admin UI from them. Dropped by the PO, 2026-12-20: not selected. It
  is one string, and the page behind it already answers 404.
- Task 06 found, and left, that at 375 px with text at 200% and user
  spacing together, the "Osaamiset" link overflows its highlight and the
  heading is 12 px wider than its column; each setting alone passes the
  gate. Dropped by the PO, 2026-12-20: not selected. The criteria each pass
  alone, and two settings together are not one of them.
- `make staging-rehearsal` cannot pass after a committed Flyway migration was
  edited in place, as competence-profile-service's V1 and V2 were after
  `v2026.12.2`: it needs the previous release's tables and the new release's
  checksum at once, so the next release will hit it. Taken by the PO,
  2026-12-20, as a task of [iteration 13](iteration-13.md): refinement
  decides what the rehearsal does when a migration was edited.
- Task 23's matcher does not check lengths, item counts, patterns or formats
  other than `uuid` and `date-time` (a comment lists them). Dropped: the task
  did not ask.
- Task 03 did not look at a warning or error alert in a browser; their
  colour pairs are in the contrast test. Dropped: the pairs are what the
  criterion needs.
- `admin-backend`'s `valkey-sessions.test.js` ("a refused refresh removes the
  session") failed once in task 28's `make verify` and passed on rerun.
  Dropped: one occurrence; a second goes into `docs/common-failures.md`.
- Under `make preview`, the two tests that sign in as `liisa` fail, because
  the preview's login redirect is `/`, not `/skills` (task 04). Dropped: they
  run and pass in the cluster, which is where they belong.
