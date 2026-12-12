# Iteration 11 — User UI design and accessibility

Goal: every osaan-ui page has a layout the PO chose from built
alternatives, the app meets WCAG 2.2 AA and a test fails when it stops
meeting it, and a signed-in user has a profile page.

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

## Tasks

Not yet refined. One line each, in the order they would run:

- **A design-task skill**: a `design-task` skill and a `Kind: design`
  marker that `scripts/check-tasks.mjs` checks, so a design task cannot
  be done without built alternatives. Round one shows three directions
  that differ in structure, not colour, as self-contained HTML mockups
  with the seed data and Finnish text, at a phone and a desktop width,
  showing the contrast of every colour pair they use. They are published
  as private Artifacts (the browser pane as a fallback) and never
  committed. The PO names the choice; the chosen direction is then built
  through `implement-task` and checked in the running app at both widths.
  The task creates `docs/design.md` and adds it to the kept docs. Open for
  refinement: the two widths.
- **Visual identity and an accessible palette** (design): colour, type
  and spacing tokens named by meaning, every text and control pair at AA,
  rating levels told apart by more than colour, and motion that stops
  (`prefers-reduced-motion`, no endless pulse). Shown on today's pages,
  so only the identity varies. A test computes the contrast of every
  declared token pair, which catches a hover or disabled state no page
  scan renders.
- **An accessibility gate**: an `@axe-core/playwright` scan of every
  osaan-ui page, signed out and as `mikko`, at both widths, in the e2e
  suite Testkube runs, and a keyboard-only run through the main flows.
  The criteria axe cannot see are checked by hand once and fixed: focus
  hidden under the sticky header (2.4.11), target size (2.5.8), status
  messages announced (4.1.3), headings and landmarks. Runs after the
  palette task, so the gate is green when it lands. `@axe-core/playwright`
  is a new dependency, which the PO approves first.
- **App shell** (design): the navigation, with a layout for phone widths
  (today the links sit in one row at every width), the signed-in user's
  menu, where the profile is reached, the page header and the footer.
  Every page uses it, so it comes before the pages.
- **Home** (design): what a signed-in user sees first. Today it shows the
  same marketing hero whether or not the user is signed in.
- **My skills** (design): browsing the catalogue, rating a skill and
  reviewing one's own profile.
- **Find talent** (design): the skill filter, the results and the team
  panel, for managers.
- **Subscriptions** (design): creating a watch, the list of watches and
  their feedback.
- **Profile** (design): a page with the user's name, email and roles, and
  the route handler that reads the signed-in user's employee record from
  `employee-service` (`GET /v1/employees/{keycloakId}`, not yet mapped in
  `orval/mapping.ts`). Read-only: Keycloak owns the user's data.
- **Sign-in, error and not-found pages** (design): `auth/signin`,
  `auth/error` and `auth/unavailable` restyled to the new identity, and a
  `not-found` page, which osaan-ui does not have.

Tasks the design tasks turn up are added after these, in the PR that
found them.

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
