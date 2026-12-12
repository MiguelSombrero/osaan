# Iteration 11 — User UI design and accessibility

Goal: every osaan-ui page has a layout the PO chose from built
alternatives, the app meets WCAG 2.2 AA and a test fails when it stops
meeting it, a signed-in user has a profile page, and the code review's
MUST findings on security, staging and account repair are resolved.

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
- **Design is refinement too.** New functionality that a design task
  turns up becomes a new task in this iteration rather than being built in
  the same PR, when it is too much for that PR.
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
- **A task found in design is written in the design task's PR**, as a
  task file with status `needs-refinement` and a line in this file.
  The PO refines it before it is implemented.
- **Iteration 11 runs before iteration 13** ("After 9" on 2026-12-11, then the
  PO moved progressive delivery to 13 on 2026-12-12, so that it comes after
  the UI iterations: it adds the most pressure on the cluster's memory).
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
- **DW-4:** The app shell, home, My skills, Find talent, Subscriptions,
  the profile, and the sign-in, error and not-found pages are each built
  to a direction the PO chose, and work at both widths.
- **DW-5:** A signed-in user reaches their profile from the user menu and
  sees the name, email and roles Osaan holds for them.
- **DW-6:** User UI HTTP responses keep Keycloak credentials on the server,
  and competence notifications go only to currently eligible recipients at
  their current addresses.
- **DW-7:** Staging's app set stays pinned to its release. The promotion and
  rollback check verifies that the version, app inventory, chart, values and
  digests agree with the published release.
- **DW-8:** A failed or interrupted staging rehearsal preserves staging
  writes and restores temporary deployment settings. Recovery data is
  available when automatic recovery fails.
- **DW-9:** The account repair procedure preserves legitimate accounts when
  an operator removes stale seed-user mappings.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-11/01-design-task-skill.md) | A design-task skill | refined |
| [02](iteration-11/02-visual-identity.md) | Visual identity and an accessible palette | refined |
| [03](iteration-11/03-accessibility-gate.md) | An accessibility gate | refined |
| [04](iteration-11/04-app-shell.md) | App shell | refined |
| [05](iteration-11/05-home.md) | Home | refined |
| [06](iteration-11/06-my-skills.md) | My skills | refined |
| [07](iteration-11/07-find-talent.md) | Find talent | refined |
| [08](iteration-11/08-subscriptions.md) | Subscriptions | refined |
| [09](iteration-11/09-profile.md) | Profile | refined |
| [10](iteration-11/10-auth-and-not-found-pages.md) | Sign-in, error and not-found pages | refined |
| [11](iteration-11/11-user-ui-token-boundary.md) | Keep Keycloak tokens inside the user UI backend | needs-refinement |
| [12](iteration-11/12-notification-recipient-authorization.md) | Check notification recipient eligibility at delivery | needs-refinement |
| [13](iteration-11/13-staging-release-inventory.md) | Pin the staging app inventory to the release | needs-refinement |
| [14](iteration-11/14-promotion-release-integrity.md) | Verify promotion and rollback against the published release | needs-refinement |
| [15](iteration-11/15-staging-rehearsal-data-safety.md) | Protect staging data during rehearsal | needs-refinement |
| [16](iteration-11/16-staging-rehearsal-interruption.md) | Restore staging after a rehearsal interruption | needs-refinement |
| [17](iteration-11/17-safe-auth-account-repair.md) | Document safe repair of stale seed accounts | needs-refinement |

The design tasks run in order from 01 to 10. The review tasks can be
refined alongside them. Task 14 uses task 13's release inventory. Tasks
found during design go in the PR that found them.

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
