# Task 04: Accessibility and translation polish

- **Status:** in-progress
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-4

## Why

Review findings UI-15, AU-15 and AU-21, checked on 2026-12-06:

**osaan-ui**
- **Nested interactive controls.** `skill-card.tsx` is a `div` with
  `role="checkbox"` that holds a remove `button` and the rating control's
  buttons. Screen readers announce a checkbox with buttons inside it, and
  keyboard focus enters a control within a control.
- **A delete button only visible on hover.**
  `competence-profile-panel.tsx:122` has `opacity-0
  group-hover:opacity-100`. A keyboard user tabs onto an invisible button.
- **A combobox without its roles.** `skill-combobox.tsx` renders a
  `listbox` with `option`s, but its input has no `role="combobox"`,
  `aria-expanded`, `aria-controls` or `aria-activedescendant`. A screen
  reader does not tell that suggestions are open or which one is active.
- **The language is forgotten.** `i18n.ts` starts at `fi` on every load,
  and the language selector stores nothing.
- **A dialog without a name.** `modal.tsx`, which the save-competences
  dialog uses, renders a `<dialog>` with a visible heading and no
  `aria-labelledby`, so a screen reader opens it unnamed. Not a review
  finding: [iteration 6](../iteration-6.md) left it, and the PO added it
  here when that iteration closed.

**Admin UI**
- **MUI speaks English.** No MUI locale is passed to the theme, so the
  table pagination ("Rows per page", "1–20 of 32") is in English while the
  rest of the page is Finnish.
- **ErrorBoundary is untranslated.** "Something went wrong" and "Try
  Again" are hard-coded, and it shows the raw `error.message` to the user.
- **Navigation is not links.** `LeftNav.tsx` uses `ListItemButton` with
  `onClick={() => navigate(...)}`. The items cannot be opened in a new tab,
  and screen readers announce buttons, not links.
- **The language is forgotten** here too: `TopBar` calls
  `i18n.changeLanguage` and stores nothing.

## Scope

- osaan-ui's skill card has no interactive control inside another. Every
  control in both UIs is visible when it has keyboard focus.
- The subscription skill combobox follows the WAI-ARIA combobox pattern.
- osaan-ui's dialog is named by its heading.
- The admin UI passes MUI's Finnish or English locale to match the chosen
  language. The ErrorBoundary's texts are translated, and it does not show
  the error's message.
- The admin UI's navigation items are links to their routes.
- Both UIs remember the chosen language across reloads, and set
  `<html lang>` to it: osaan-ui in a cookie its server reads, the admin
  UI in `localStorage`.

## Constraints

- No new dependency. MUI ships its locales (`@mui/material/locale`).
  Remembering the language needs a few lines, not
  `i18next-browser-languagedetector`.
- **osaan-ui remembers the language in a cookie.** Decided by the PO at
  refinement on 2026-12-06 ("Cookie"): the server renders the chosen
  language and `<html lang>` from the first byte, with no flash of Finnish
  and no hydration mismatch. The admin SPA uses `localStorage`.

## Open questions

**None.**

## Acceptance criteria

- [ ] Component tests fail today and pass after (`npm test` in each UI):
      - the skill card has no button inside its checkbox;
      - the delete button has no hover-only opacity when focused;
      - the combobox input carries `role="combobox"` and
        `aria-expanded`, and `aria-activedescendant` follows the arrow
        keys;
      - the dialog's accessible name is its title;
      - the pagination reads in Finnish;
      - the ErrorBoundary's text comes from the locale files;
      - the navigation items are links;
      - a chosen language survives a remount.
- [ ] The e2e suites switch the language, reload, and still see it
      (`make cluster-verify`)
- [ ] `make verify` passes
