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
- **DW-6:** No HTTP response of osaan-ui carries a Keycloak token: the
  auth route serves only the endpoints osaan-ui uses.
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
| [08](iteration-11/08-subscriptions.md) | Subscriptions in Find talent | refined |
| [09](iteration-11/09-profile.md) | Profile | refined |
| [10](iteration-11/10-auth-and-not-found-pages.md) | Sign-in, error and not-found pages | refined |
| [11](iteration-11/11-user-ui-token-boundary.md) | Keep Keycloak tokens inside the user UI backend | done |
| [12](iteration-11/12-notification-recipient-authorization.md) | Check notification recipient eligibility at delivery | dropped |
| [13](iteration-11/13-staging-release-inventory.md) | Pin staging and its promotion check to the release | done |
| [14](iteration-11/14-promotion-release-integrity.md) | Verify promotion and rollback against the published release | dropped |
| [15](iteration-11/15-staging-rehearsal-data-safety.md) | Protect staging data during rehearsal | dropped |
| [16](iteration-11/16-staging-rehearsal-interruption.md) | Restore staging after a rehearsal is interrupted or fails | done |
| [17](iteration-11/17-safe-auth-account-repair.md) | Document safe repair of stale seed accounts | dropped |
| [18](iteration-11/18-multi-skill-search.md) | Search by several skills at once | needs-refinement |
| [19](iteration-11/19-remove-subscriptions-page.md) | Remove the Subscriptions page | needs-refinement |
| [20](iteration-11/20-multi-condition-subscriptions.md) | Subscriptions with several conditions | needs-refinement |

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
