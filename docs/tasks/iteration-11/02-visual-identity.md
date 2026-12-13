# Task 02: Visual identity and an accessible palette

- **Status:** in-progress
- **Kind:** design
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-2, DW-4

## Why

osaan-ui's palette fails WCAG 2.2 AA where it matters most. Measured on
2026-12-11 from `src/app/globals.css`:

- White text on the primary button (`saffron-600`) is 3.41:1, and the
  focus ring against the page 3.25:1. Normal text needs 4.5:1, and a focus
  indicator 3:1.
- The footer's `stone-400` on the page background is 2.47:1.
- Rating levels 1 and 2 are 1.6:1 against white. A graphical object that
  carries meaning needs 3:1, and the levels differ only in colour.
- `pulse-dot` animates forever on Subscriptions, with no way to stop it,
  and nothing honours `prefers-reduced-motion`.

The colours are named by hue (`stone-600`, `saffron-600`), and about 30
components use those names or hex values directly. A contrast check on the
theme alone would therefore miss most of what the pages render. Every page
task after this one builds on the identity, so it comes before them.

## Scope

- **Three identities**, shown on today's pages (home and My skills at
  least) so that only the identity varies: feel, typefaces, colour and
  spacing. The PO chooses one through the `design-task` skill.
- **Tokens named by meaning** in `globals.css`, such as `--action`,
  `--action-text`, `--text-muted`, `--focus-ring`, `--surface` and
  `--rating-1` to `--rating-5`, for colour, type and spacing. A hue scale
  may stay as the source of the tokens, inside `globals.css` only.
- **Every component uses the tokens.** No hue-named colour utility
  (`stone-*`, `saffron-*`) and no hex or `rgb()` colour remains outside
  `globals.css`.
- **AA for every declared pair:** text at 4.5:1 (3:1 for large text), and
  controls, focus indicators and meaningful graphics at 3:1 against what
  they sit on. This includes hover, disabled and selected states.
- **Rating levels told apart by more than colour**, for example a filled
  count, a number or a label. The rating input's look changes here; its
  layout is My skills' (task 06).
- **Motion that stops:** under `prefers-reduced-motion: reduce` no
  animation or transition moves, and nothing animates for more than five
  seconds for anyone (WCAG 2.2.2), so `pulse-dot` goes.
- `docs/design.md` gains the chosen feel, typography, colour and what each
  token means.

## Constraints

- [Task 01](01-design-task-skill.md)'s skill runs this task.
- A pair is declared next to the tokens, as data the test reads: foreground
  token, background token and the ratio it needs. A state that no page scan
  renders, such as hover or disabled, is caught here.
- The test computes contrast with the WCAG 2.x relative-luminance formula,
  in its own code: no new dependency.
- No dark theme ([not taken up](../iteration-11.md#tasks)).
- The widths, the criteria axe cannot see, the look at the built page on
  `make preview` and the recorded choice follow
  [task 01's constraints](01-design-task-skill.md#constraints).

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-13: "C is the one
      to take into next iteration", then, of round two, "K2 and T1"
- [ ] A Vitest test computes the contrast of every declared token pair and
      fails when one falls below its required ratio. It fails on today's
      `globals.css` (white on `saffron-600` is 3.41:1). It runs with
      `npm test` in `ui/osaan-ui`.
- [ ] A test fails on a hue-named colour utility or a hex or `rgb()`
      colour in `src/` outside `globals.css`. It finds about 30 files
      today. It runs with `npm test` in `ui/osaan-ui`.
- [ ] `e2e/tests/osaan-ui-styles.spec.ts` checks the new tokens, and with
      `prefers-reduced-motion: reduce` emulated, it finds no running
      animation on Subscriptions. It passes in `make cluster-verify`.
- [ ] `make verify` is green.
