# Task 03: Visual identity and an accessible theme

- **Status:** in-progress
- **Kind:** design
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-3, DW-5

## Why

The admin UI's look is `src/theme.ts`: an indigo primary, an amber
secondary, Merriweather headings and Roboto text, set before any design
intent existed. Measured on 2026-12-12, most text passes AA, but not every
pair that carries meaning:

- The navigation's focus ring (`secondary.main`, `#f9a825`) is 1.97:1
  against the white drawer. A focus indicator needs 3:1.
- The outlined text field's border (MUI's default `rgba(0, 0, 0, 0.23)`)
  is 1.74:1 against white, and nothing else marks the field.
- `text.secondary` on the page background is 4.51:1, AA by 0.01.

No component sets a colour outside the theme today, but nothing keeps it
so, and a contrast test on the theme alone would miss one that did.
Iteration 11 names osaan-ui's tokens by meaning (`--action`,
`--text-muted`) so that this iteration can decide whether the admin UI
takes them. Nothing in the admin UI tests contrast, and the shell and
page tasks after this one build on the identity.

## Scope

- **osaan-ui's chosen identity applied to the admin UI**: round one
  shows three ways of carrying [iteration 11 task 02](../iteration-11/02-visual-identity.md)'s
  identity into an admin tool, on today's Skills page, such as how dense
  the table is, how strong the colour and how the type scales. The PO
  chooses one through the `design-task` skill.
- **The MUI theme takes osaan-ui's tokens by meaning**: `--action`,
  `--text-muted`, `--focus-ring`, `--surface` and the rest map onto the
  palette's roles (primary, text, divider, focus) and any custom ones,
  with the same values. Typefaces and spacing follow osaan-ui's, and the
  fonts the admin UI bundles change with them.
- **Every component uses the theme.** No hex, `rgb()` or `rgba()` colour,
  and no MUI colour import such as `@mui/material/colors`, outside
  `src/theme.ts`.
- **AA for every declared pair**: text at 4.5:1 (3:1 for large text), and
  controls, input borders, focus indicators and meaningful graphics at 3:1
  against what they sit on, hover, selected, disabled and error states
  included.
- **Motion that stops**: under `prefers-reduced-motion: reduce` no MUI
  transition or ripple moves, and nothing animates for more than five
  seconds (WCAG 2.2.2). The loading spinner is the case to decide.
- `docs/design.md` gains how the admin UI applies the identity and what
  each theme role means.

## Constraints

- Iteration 11's [task 01](../iteration-11/01-design-task-skill.md)'s
  skill runs this task, and the PO looks at it on [task 02](02-admin-ui-preview.md)'s
  preview.
- Decided before refinement ([iteration 11](../iteration-11.md#decided-before-refinement)):
  no shared component library, so the admin UI keeps MUI and its theme.
- No dark theme, as in [iteration 11](../iteration-11.md#tasks).
- The test computes contrast with the WCAG 2.x relative-luminance formula,
  in its own code, as osaan-ui's does.
- **The admin UI takes osaan-ui's chosen identity, mapped into the MUI
  theme**, so both UIs look like one product. PO, 2026-12-12: "osaan-ui's,
  mapped". So this task runs after iteration 11 task 02 is merged.
- A pair is declared beside the palette in `src/theme.ts`, as data the
  test reads: foreground role, background role and the ratio it needs,
  as osaan-ui declares its pairs next to its tokens.
- The widths, the criteria axe cannot see, the look at the built page on
  [task 02](02-admin-ui-preview.md)'s preview and the recorded choice
  follow [task 04's constraints](04-accessibility-gate.md#constraints)
  and [iteration 11 task 01's](../iteration-11/01-design-task-skill.md#constraints).

- **The direction, from two rounds of mockups** (the PO's words are in the
  first criterion). Round one (A compact, B balanced, C strong and roomy):
  PO, 2026-12-18: "I like the skill search and list as it is now in option C,
  use that." So this task takes C's look: Fraunces and DM Sans at osaan-ui's
  scale, 56 px rows, a brand-soft table header, white cards on the warm
  page, the orange action. Round two varied the shell and the pagination:
  A's thin plum top bar and white left navigation around C's search and
  list, and pagination as named "Edellinen" and "Seuraava" buttons with
  "Sivu 2 / 6" between them (P1). The shell's structure and the
  pagination are [task 05](05-app-shell.md)'s and
  [task 06](06-skills.md)'s, which carry that direction in their
  constraints; this task builds only the theme they sit on.

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-18: "C2 with P1 but minor change: top bar language selection, log in/out just like in Osaan UI, so behind the dropdown. No profile selection since there is no profile in Admin UI. You can proceed to implementation with this"
- [ ] A Vitest test computes the contrast of every declared pair in the
      theme and fails when one falls below its required ratio. It fails on
      today's theme (the focus ring at 1.97:1). It runs with `npm test` in
      `ui/osaan-admin-ui/frontend`.
- [ ] A test fails on a hex, `rgb()` or `rgba()` colour, or a MUI colour
      import, in `src/` outside `src/theme.ts` and the generated client,
      shown failing on a planted colour before it is removed. It runs with
      `npm test` in `ui/osaan-admin-ui/frontend`.
- [ ] An e2e test with `prefers-reduced-motion: reduce` emulated finds no
      running animation or transition on Skills while a skill is deleted.
      It passes in `make cluster-verify`.
- [ ] `make verify` is green.
