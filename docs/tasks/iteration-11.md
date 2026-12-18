# Iteration 11 — User UI design and accessibility

Goal: every osaan-ui page has a layout the PO chose from built
alternatives, the app meets WCAG 2.2 AA and a test fails when it stops
meeting it, a signed-in user has a profile page, and the project
review's MUST findings are fixed or dropped with a reason.

Today osaan-ui's pages have no designed layout: home, My skills, Find
talent and Subscriptions each appeared with the feature they serve. Nothing
tests accessibility, and the palette fails AA where it matters most.
Measured on 2026-12-11 from `globals.css`:

- White text on the primary button (`saffron-600`) is 3.41:1, and the
  focus ring against the page 3.25:1. Normal text needs 4.5:1.
- The footer's `stone-400` on the page background is 2.47:1.
- Rating levels 1 and 2 are 1.6:1 against white. A graphical object that
  carries meaning needs 3:1.
- `pulse-dot` animates forever, with no way to stop it and no
  `prefers-reduced-motion` rule.

There is no profile page: a user cannot see the name, email and roles
Osaan holds for them.

## Decided before refinement

The PO set the scope on 2026-12-11:

- **WCAG 2.2 AA is the minimum standard**, proven by tests. Where today's
  colours fail its contrast criteria, the palette changes.
- **Every page is a design task**: home, My skills, Find talent,
  Subscriptions and the new profile page. A design task builds
  alternatives as prototypes, the PO tests and chooses, and the chosen one
  is built in the same task. A process for that comes first, as a skill.
- **A design task builds the functionality its design needs.** A new page
  brings new functionality with it, so the design and its implementation
  are not split into two tasks. The PO may still ask for a task of its own
  in the middle of a design task; that needs no documenting. PO,
  2026-12-12: "I don't want artificially split the design and the
  implementation".
- **The profile page is minimal**: the user's basic information, easy to
  find.
- **Iteration 12 does the same for the admin UI.**

The PO decided on 2026-12-11, after the agent's analysis:

- **No shared component library** ("No library"). No component is
  identical today: osaan-ui is Next.js with Tailwind 4, the admin UI is
  Vite with MUI 9, and their palettes and fonts differ. A shared component
  would mean rewriting one UI onto the other's stack, and a shared package
  would add workspace tooling and change both Docker builds, for no
  component in common. This iteration names its tokens by meaning
  (`--action`, `--text-muted`), not by hue, so iteration 12 can decide
  whether the admin UI takes them.
- **`docs/design.md` holds only the standing design intent**: the chosen
  feel, typography, colour and what each token means, the accessibility
  standard and the layout rules later tasks are held against. It records
  no rejected directions: design is a matter of taste, the PO's opinion
  may change often, and a history of choices would bloat the file. It is
  added to the kept docs in [README.md](README.md#documentation).
- **Iteration 11 runs before [iteration 23](iteration-23.md).** The PO
  placed progressive delivery after the UI iterations on 2026-12-12
  because it adds the most pressure on the cluster's memory.
- **The seven MUST findings from the project review belong in iteration
  11.** The PO added them on 2026-12-12 after the original refinement.

## Done when

- **DW-1:** A design task cannot be marked `done` without the PO's named
  choice among built alternatives: `scripts/check-tasks.mjs` rejects one
  that lacks it, the `design-task` skill orders the work, and
  `docs/design.md` holds the standing design intent.
- **DW-2:** Every colour pair osaan-ui declares meets WCAG 2.2 AA
  contrast, a test fails when one stops meeting it, and no component uses
  a colour outside the tokens. Motion stops for a user who asks for less.
- **DW-3:** An axe scan of every osaan-ui page, signed out and as
  `mikko`, at both widths, and a keyboard-only run through the main flows
  pass in the `osaan-ui-e2e` Testkube workflow.
- **DW-4:** The app shell, home, My skills, Find talent with its
  subscriptions, the profile, and the sign-in, error and not-found pages
  are each built to a direction the PO chose, and work at both widths. A
  separate Subscriptions page does not exist.
- **DW-5:** A signed-in user reaches their profile from the user menu and
  sees the name, email and roles Osaan holds for them.
- **DW-6:** No HTTP response of osaan-ui carries a Keycloak access or
  refresh token, and the auth route serves only the endpoints osaan-ui
  uses. Sign-out alone hands the browser the ID token, as the
  `id_token_hint` of Keycloak's logout URL.
- **DW-7:** Staging runs the apps its release names, whatever `dev`'s
  `apps.json` says. The promotion and rollback check rejects a digest of
  another release, an inventory that differs from the tag's and a tag
  without staging's values.
- **DW-8:** An interrupted or failed staging rehearsal puts back the
  triggers, auto-sync and revision it changed, or says what it could not,
  and keeps the database dump when restoring it fails.
- **DW-9:** A manager searches Find talent by up to five skills at once,
  best score first, and subscribes to that search: the owner is mailed
  once when a rating change makes a person newly meet every condition.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-11/01-design-task-skill.md) | A design-task skill | done |
| [02](iteration-11/02-visual-identity.md) | Visual identity and an accessible palette | done |
| [03](iteration-11/03-accessibility-gate.md) | An accessibility gate | done |
| [04](iteration-11/04-app-shell.md) | App shell | done |
| [05](iteration-11/05-home.md) | Home | done |
| [06](iteration-11/06-my-skills.md) | My skills | done |
| [07](iteration-11/07-find-talent.md) | Find talent | done |
| [08](iteration-11/08-subscriptions.md) | Subscriptions in Find talent | done |
| [09](iteration-11/09-profile.md) | Profile | done |
| [10](iteration-11/10-auth-and-not-found-pages.md) | Sign-in, error and not-found pages | done |
| [11](iteration-11/11-user-ui-token-boundary.md) | Keep Keycloak tokens inside the user UI backend | done |
| [12](iteration-11/12-notification-recipient-authorization.md) | Check notification recipient eligibility at delivery | dropped |
| [13](iteration-11/13-staging-release-inventory.md) | Pin staging and its promotion check to the release | done |
| [14](iteration-11/14-promotion-release-integrity.md) | Verify promotion and rollback against the published release | dropped |
| [15](iteration-11/15-staging-rehearsal-data-safety.md) | Protect staging data during rehearsal | dropped |
| [16](iteration-11/16-staging-rehearsal-interruption.md) | Restore staging after a rehearsal is interrupted or fails | done |
| [17](iteration-11/17-safe-auth-account-repair.md) | Document safe repair of stale seed accounts | dropped |
| [18](iteration-11/18-multi-skill-search.md) | Search by several skills at once | done |
| [19](iteration-11/19-remove-subscriptions-page.md) | Remove the Subscriptions page | done |
| [20](iteration-11/20-multi-condition-subscriptions.md) | Subscriptions with several conditions | done |

The design tasks run in order from 01 to 10. The PO dropped the separate
Subscriptions page on 2026-12-15 ("I want to drop Subscriptions page and add
subscription functionality in the Find Talent page"): task 08 builds the
subscriptions into Find talent, task 19 follows it at once and removes the
page, task 18 then lets a search hold several conditions, and task 20 lets a
subscription hold them too. The PO placed 18 to 20 in this iteration,
2026-12-16 ("All in 11; button waits"): until 20 merges, "Tilaa haku" waits
while the box holds more than one condition. Tasks 11, 13 and 16, from
the project review, touch none of the design tasks' files and can run
alongside them. Of the review's findings, task 14 is merged into 13 and
15's recovery data into 16; 12, 15 and 17 are dropped, each file says
why.

Not taken up:

- **Component tests with axe in Vitest:** jsdom computes no styles, so
  axe there finds only missing names and roles, which the tests' rule of
  finding elements by role and name already catches.
- **A component catalogue such as Storybook:** a new dependency and its
  build, where Artifacts already show a direction without shipping it.
- **A dark theme:** it doubles the contrast work. A task of its own once
  the light identity has settled, if the PO wants it.
- **Keycloak's sign-in page:** its theme is Keycloak's own, outside
  osaan-ui.

## Closing notes

The `Done when` criteria were checked on `dev` (`3c528f23`, task 20's merge)
on 2026-12-18, against the running cluster. `make cluster-status` passed:
every ArgoCD Application Synced and Healthy, dev's five services and
osaan-ui running that commit's images. The `osaan-ui-e2e` workflow, which
the image update triggered, passed on it (execution 47). Every task PR of
the iteration passed `verify-passed` before it merged; `make verify` was
not run again at this commit.

- **Seen running, in `osaan-ui-e2e` on `3c528f23`:**
  - DW-3: the axe scans of every scene, signed out, as `mikko` and as
    `petri`, at 375 and 1280 px, the 320 px reflow and the keyboard-only
    runs.
  - DW-4: no `subscriptions` page is left in `src/app`; Find talent holds
    the subscriptions.
  - DW-5: the profile is reached from the user menu and shows name, email,
    roles and competences.
  - DW-6: the session cookie carries no Keycloak token, and the sign-out
    flow works.
  - DW-9: a manager's search by several skills lists the best sum first,
    and a subscription of two conditions mails its owner once when one
    request meets both.
- **Shown by a task's PR only:** `scripts/check-tasks.mjs` rejecting a
  design task without the PO's named choice, and `docs/design.md` (DW-1,
  task 01); the colour-pair test failing when a pair drops below AA, and
  the reduced-motion rule (DW-2, task 02); the token-boundary test, which
  fails on the old route (DW-6, task 11); the promotion and rollback check
  rejecting another release's digest, a different inventory and a tag
  without staging's values (DW-7, task 13); the rehearsal restoring what
  it changed after an interruption, and keeping the dump (DW-8, task 16).
  DW-7 and DW-8 concern the rehearsal on the PO's machine; staging itself
  still runs `v2026.12.2`, and `staging-smoke` last ran on 2026-12-12.
- **DW-6's wording changed** at close-out: sign-out sends the browser to
  Keycloak's logout URL with the ID token as `id_token_hint`. The PO,
  2026-12-13, accepted it if it opens no vulnerability; on the local stack
  all four services and `userinfo` answered 401 to that token.

The findings the tasks left:

- The staging rehearsal gap and the smaller memory-budget gap (task 13).
  Dropped by the PO, 2026-12-13 ("Yes, drop it"): they matter only when a
  service is added to or removed from `dev` ahead of staging, none is
  planned, and whoever adds one fixes it then.
- Tasks 12, 14, 15 and 17 were dropped or merged during refinement; each
  file says why.
- The Kustomize cache in `scripts/memory-budget.mjs` is written in place
  (task 06's PR session noticed it). Dropped by the PO, 2026-12-18 ("Drop
  it"): it has never been seen to fail.
- Task 02 left skipped heading levels, missing landmarks on the sign-in
  error page and unannounced search results and notices to tasks 04 to 10.
  The axe gate passes on every scene, so none is left that it can see.
