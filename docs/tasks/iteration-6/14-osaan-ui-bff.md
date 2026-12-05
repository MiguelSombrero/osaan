# Task 14: osaan-ui routes without a fake employee id, and complete translations

- **Status:** needs-refinement
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-4

## Why

**The route path lies about whose profile it serves.**
`/api/competences/{employeeId}` and `…/{competenceId}` ignore
`employeeId`; competence-profile-service takes the user from the token.
`orval/mapping.ts:44-65` adds the parameter (`extraPathParams`) only so
that the browser path has it. `src/app/competences/page.tsx:25-28` waits
for the session, with a `'local'` fallback, just to build that path. The
next feature, "a manager views an employee's profile", would call
`/api/competences/<id>` and silently get the manager's own profile.

**Other defects in the same pages:**
- The save dialog looks skill names up in `useGetSkills({ size: 100 })`
  (`page.tsx:42-43`). Once the catalogue passes 100 skills (85 are seeded),
  a saved skill can be missing from the confirmation, and every page load
  makes the extra request.
- Three translation keys are missing in both locales: `composerHintToEmail`,
  `ledgerLoadError` and `toastError`.
- Labels are hard-coded in English: "Remove …", "Close dialog", "Clear
  search", "Search…", "Loading", "max", and the language selector.
- `src/app/layout.tsx:43` sets `lang="en"`, although Finnish is the default,
  and never updates it.
- The subscription composer (`subscription-composer.tsx:41-44`) resets
  before the save settles, so a failed create loses the input. Toast timers
  hide each other's toasts.

## Scope

- The competence routes no longer take an employee id. They serve the
  signed-in user's own profile at a path that says so, and the mapping, the
  generated client, the hooks and the e2e tests follow. Loading the profile
  no longer waits for the session.
- The save dialog lists exactly the selected skills by name, without a
  catalogue fetch.
- Every `t()` key exists in both locales, and the listed labels are
  translated. `<html lang>` follows the chosen language.
- The composer keeps its input when a create fails. A newer toast is never
  hidden early by an older toast's timer.

## Constraints

- This task follows [task 10](10-error-statuses.md), which builds the
  shared route helper and the ProblemDetail contract, and
  [task 08](08-manager-roles.md), which moves roles to the access token.
- The browser contract still goes through `orval/mapping.ts`
  ([architecture](../../architecture.md), Key decisions). Keep the drift
  check and the test that every mapped operation has a route handler.
- The key-existence test reads every literal `t('…')` call and both locale
  files. It checks that two places agree, which no type check catches, so
  it earns its place under the project's test rule.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test asserts that every literal `t()` key in `src/` exists in both
      the Finnish and English locale files. It fails today on the three
      missing keys. `npm test` in `ui/osaan-ui`
- [ ] Route-handler and hook tests use the new competence routes, with no
      employee id anywhere in the browser contract. `npm test` and
      `npm run generate:client` with no drift, in `ui/osaan-ui`
- [ ] A component test: with a selected skill outside the first 100, the
      save dialog names it. A failed subscription create keeps the chosen
      skill and rating. They fail today. `npm test` in `ui/osaan-ui`
- [ ] `make cluster-verify` passes the osaan-ui e2e workflow on the new
      routes
