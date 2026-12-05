# Task 08: Manager-only features enforced, from one shared security configuration

- **Status:** needs-refinement
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-1

## Why

The README and `docs/architecture.md` say that managers search for talent and
subscribe to skills. Neither rule is enforced:

- **The services allow any USER.**
  `competence-profile-service/…/SecurityConfig.java:58` covers
  `/v1/competences/**`, the search included, with `hasRole("USER")`.
  `competence-matching-service/…/SecurityConfig.java:58` does the same for
  `/v1/subscriptions/**`. The security tests pin USER as allowed
  (`subscriptions_userOrInheritedRole_areAllowed`).
- **osaan-ui only hides the links.** Its role check is used only by
  `nav-bar.tsx`. `src/proxy.ts`, the pages `/manager` and `/subscriptions`,
  and the routes `api/employees/search` and `api/subscriptions` check for a
  session, never a role. The comment in `src/lib/auth/roles.ts` says "the
  services check the token for real", which they do not.
- **Example:** `liisa` (USER) calls
  `GET /api/employees/search?skillName=java&minRating=1` and gets every Java
  holder's name, email and rating. She can also subscribe to alerts.
- **ADMIN is treated inconsistently.** osaan-ui's `MANAGER_ROLES` leaves
  ADMIN out, while every service's role hierarchy says ADMIN implies
  MANAGER. So `anna` never sees the manager pages.
- **osaan-ui's roles go stale.** They are read once, when the session is
  created (`src/lib/auth/options.ts:56-68`), and the session slides for up
  to 24 hours.
- **The security setup is copied four times.** Each service has its own
  copy of the JWT role converter, the role hierarchy and both filter
  chains. osaan-core's `SecurityConfigBase` is used nowhere, and only
  skill-catalog tests the converter's edge cases. A role rule has to be
  changed in four places.

## Scope

- osaan-core provides the security configuration every service shares:
  - the realm-role converter;
  - the role hierarchy (ADMIN > MANAGER > USER);
  - the ProblemDetail entry point and access-denied handler;
  - the sign-in-off chain;
  - a chain builder.

  Each service declares only its path-to-role rules. `SecurityConfigBase`
  and the four copies are gone, and the converter's edge-case tests move
  to osaan-core.
- competence-profile-service requires MANAGER for `GET /v1/competences/search`.
  competence-matching-service requires MANAGER for `/v1/subscriptions/**`.
  The security tests assert that USER is refused, and that MANAGER and
  ADMIN are allowed.
- In osaan-ui, a signed-in user without MANAGER or ADMIN gets a 404 page at
  `/manager` and `/subscriptions`, and a 404 from `api/employees/search`
  and `api/subscriptions*`. The roles come from the current access token
  on every check, not from the session.
- ADMIN counts as a manager in osaan-ui's navigation.

## Constraints

- **Managers only, ADMIN included.** Decided by the PO after the review:
  "Yes, managers only".
- **404, not "no access".** Decided by the PO at refinement: "Show 404 not
  found page when user does not have right to see the page. Reasoning: we
  don't want user even know that this page exists if she has no right to
  see it." The osaan-ui pages render Next.js's not-found page. The BFF
  routes answer 404 problem+json ([task 10](10-error-statuses.md)'s
  contract) before calling the service. The services keep answering 403:
  the rule is about what a browser user sees.
- The sign-in-off (`app.auth.disabled`) and `local` profile behaviour stays
  as it is. Its user `mikko` is a MANAGER.
- Task [12](12-in-cluster-surfaces.md) changes the same security
  configuration after this task: it limits actuator and adds an audience
  check.

## Open questions

**None.**

## Acceptance criteria

- [ ] The security tests in competence-profile-service and
      competence-matching-service assert 403 for USER, and 200/201 for
      MANAGER and ADMIN, on search and subscriptions. They fail today.
      `(cd microservices && ./mvnw verify)`
- [ ] osaan-core tests the shared converter and hierarchy, and every
      service's existing security tests pass on the shared configuration.
      `(cd microservices && ./mvnw verify)`
- [ ] osaan-ui tests: a USER's request to `api/employees/search` and
      `api/subscriptions` answers 404 with no upstream call; `/manager`
      renders the not-found page for a USER; an ADMIN token passes the
      manager check. They fail today. `npm test` in `ui/osaan-ui`
- [ ] `make cluster-verify` passes the osaan-ui e2e workflow, with a test
      that a USER opening `/manager` sees the 404 page
