# Design

The standing design intent of Osaan's UIs, held against every page. It says
what holds now: no rejected directions and no history. The
[design-task skill](../.claude/skills/design-task/SKILL.md) orders how a page
is designed.

## Standard

**WCAG 2.2 AA is the minimum.** Where a choice of taste conflicts with it,
the standard wins.

## Widths

- Every page is designed, built and tested at **375 px** and **1280 px**.
- At **320 px** it reflows: the page never scrolls sideways (1.4.10). A wide
  data table may scroll inside its own area.

## Layout

- Every page has the same landmarks: header, navigation, main and footer.
- One `h1` names the page, and heading levels are not skipped.
- Reading and focus order follow what is seen.
- Nothing needs hover or dragging: every action works with a click, a tap
  and the keyboard.
- Colour is never the only way a state or a value is told.
- Text enlarged to 200 % loses no content or function.

## Checked by hand

An axe scan does not settle these, so each designed page is checked for them
in the running app, at both widths:

| Criterion | What to check |
|---|---|
| Focus not obscured (2.4.11) | Tabbing through the page, no focused element is entirely hidden under the sticky header |
| Target size (2.5.8) | Each pointer target is at least 24 × 24 CSS px, or has that much room of its own |
| Status messages (4.1.3) | Saving, errors, loading and result counts are announced without moving focus: the live region is there before its text |
| Headings and landmarks | As under Layout, read from the accessibility tree, with repeated landmarks named apart |
