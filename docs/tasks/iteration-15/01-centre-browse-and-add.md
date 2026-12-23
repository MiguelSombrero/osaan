# Task 01: Centre Browse & Add Skills

- **Status:** needs-refinement
- **Iteration:** [15](../iteration-15.md)
- **Covers:** DW-1

## Why

On My skills the "Browse & Add Skills" content sits left of the middle of its
area. `src/app/competences/page.tsx` caps it at `max-w-4xl` (56 rem) and does
not centre it, so all the spare width falls on the right: about 96 px in a
1440 px window, and more in a wider one.

## Scope

- From tablet width up, the heading, search field, skill cards and page
  buttons sit in the middle of the area right of the competences panel.
- Nothing changes where the area is no wider than the content, phones
  included.
- The competences panel stays at the left edge.

## Constraints

- [docs/design.md](../../design.md) holds the layout rules. If the centred
  content is an exception to its alignment rule, it is noted there under My
  skills.
- Look at the page on `make preview` at 375, 768, 1440 and 1920 px. The PR
  says how it looked.
- PO, 2026-12-23: the content is centred in the area right of the competences
  panel, not in the window. The heading, search and cards move as one block,
  and its text stays left-aligned.

## Open questions

**None.**

## Acceptance criteria

- [ ] A browser test on My skills at 1440 px and 1920 px finds the space left
      and right of the content equal to within 1 px. It fails today and
      passes with `make e2e-preview`.
- [ ] `make verify` is green.
