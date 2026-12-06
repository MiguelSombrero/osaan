# Task 05: Admin skill list details

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-4

## Why

Review findings AU-11, AU-18, AU-19 and AU-20, checked on 2026-12-06 in
`ui/osaan-admin-ui/frontend/src/skill/` and the admin backend:

- **The list flashes on every page and search.** `SkillList` replaces the
  table with a spinner while `isLoading`. The query has no
  `placeholderData`, so each page change or keystroke-debounced search
  empties the table.
- **Two requests per search change.** When the search changes while on
  page 2 or later, `useSkillSearchParams` first queries the new term on the
  old page, then resets `page` and queries again.
- **Names are checked untrimmed.** `SkillForm` validates `required`,
  `minLength` and `maxLength` on the raw input, then submits it trimmed.
  Three spaces pass the check and send an empty name, and 50 characters
  plus a space fail it, although the trimmed name fits.
- **The duplicate check sees one page.** `isExactMatch` looks only at the
  20 skills of the current page of partial matches. A duplicate on page 2
  enables "Add", and the service answers 409.
- **URL state is trusted.** `?page=-3`, `?size=100000` and `?order=sideways`
  go to the service as they are.
- **A failed sign-in callback answers JSON.** When Keycloak redirects back
  with an error, or the state does not match, express-openid-connect's
  error reaches `errorHandler.js`. The browser, which is on a page
  navigation and not an XHR, gets a problem+json document.

## Scope

- The table keeps the previous rows, dimmed, while the next page or search
  loads.
- One search change sends one request.
- The name is validated as it will be saved: trimmed, not blank, at most
  50 characters.
- A duplicate is reported however many skills match: the service's 409
  is shown as a translated "skill already exists".
- `page`, `size` and `order` outside their allowed values fall back to the
  defaults (page 0, the sizes the paginator offers, `asc`/`desc`).
- A sign-in callback error redirects to the admin UI with a translated
  "sign-in failed, try again" message.

## Constraints

- Runs after [task 04](04-accessibility-translation.md), which also edits
  the skill list and its translations.
- **Duplicates are caught from the 409.** Decided by the PO at refinement on
  2026-12-06 ("After submit, from the 409"): the page-based `isExactMatch`
  check is removed. The service's 409 is shown as a translated "skill
  already exists". No lookup request per keystroke.

## Open questions

**None.**

## Acceptance criteria

- [ ] Frontend tests with MSW fail today and pass after (`npm test` in
      `ui/osaan-admin-ui/frontend`):
      - the rows stay while the next page loads;
      - a search change on page 2 sends exactly one request;
      - "   " and a 51-character trimmed name are refused, and 50
        characters plus spaces are accepted;
      - a 409 on submit shows "skill already exists";
      - invalid URL parameters are replaced by the defaults.
- [ ] A backend test: a callback with `error=access_denied` answers a
      redirect, not JSON. `npm test` in `ui/osaan-admin-ui/backend`
- [ ] `make verify` passes, and `make cluster-verify` passes the admin e2e
      workflow
