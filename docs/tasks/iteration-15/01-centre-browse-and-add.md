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

## Open questions

1. **Centred in what?** Recommended: the area right of the competences panel,
   which is what looks uneven today. The alternative, the middle of the whole
   window, would leave uneven space beside the panel again.
2. **Do the heading and search field move too?** Recommended: yes, the whole
   block moves as one and its own text stays left-aligned. The alternative
   is to centre the cards alone, which breaks their shared left edge.

## Acceptance criteria

- [ ] A browser test on My skills at 1440 px and 1920 px finds the space left
      and right of the content equal to within 1 px. It fails today and
      passes with `make e2e-preview`.
- [ ] The page was looked at on `make preview` at 375, 768, 1440 and 1920 px,
      and the PR says how it looked.
- [ ] `make verify` is green.
