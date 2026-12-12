# Task 01: Remove the employees page

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-1

## Why

The admin UI's navigation offers "Työntekijät" (Employees), and the page
behind it says only "Työntekijöiden näkymä ei ole vielä valmis." No
backend route serves employees to the admin UI: its proxy allowlist holds
skill-catalog-service's paths only, and `/api/v1/employees` answers 404.
The page is used for nothing, yet it is a link an admin can follow, a
state the accessibility gate would scan and an item the shell's design
would have to place. Removing it first lets the shell be designed for the
one page the admin UI has.

## Scope

- `src/pages/EmployeesPage.tsx`, its lazy import and its route in
  `App.tsx` are removed, so `/employees` falls to the catch-all 404 route.
- The navigation link and the `employees` and `employeesNotImplemented`
  texts in both locales are removed.
- The tests that follow the employees link or name its page are removed
  or turned to what still holds: `App.test.tsx`'s employees navigation
  test goes, and its non-admin test opens another route. The e2e test
  `a user without the admin role sees the 404 page` stops looking for the
  employees link and page.
- The admin UI's README and the root README stop saying that admins
  manage employees.

## Constraints

- Decided before refinement ([iteration 12](../iteration-12.md#decided-before-refinement)):
  the page is removed.
- The backend's test that `/api/v1/employees` answers 404 stays: it
  proves an unlisted path reaches no service, and the path is only its
  example.
- The navigation keeps its one Skills link until [task 05](05-app-shell.md)
  redesigns the shell, which decides whether a navigation stays. Settled
  at refinement, 2026-12-12, as the shell is task 05's.

## Open questions

**None.**

## Acceptance criteria

- [ ] `App.test.tsx`, without the employees test, still proves that an
      unknown address shows the 404 page and that a non-admin sees it on
      every route. It runs with `npm test` in `ui/osaan-admin-ui/frontend`.
      No test is added to check that the page stays removed: the
      unknown-address test already covers `/employees`.
- [ ] The admin e2e suite passes in `make cluster-verify`.
- [ ] `make verify` is green.
