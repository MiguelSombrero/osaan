# Task 06: Dead code and doc drift

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-6

## Why

Review findings UI-12, UI-13, UI-17, AU-14, MS-14, MS-19, AR-11, PL-21 and
PL-27, checked on 2026-12-06 where the code allowed:

- **Unused code and dependencies.** Both UIs, osaan-core and the services
  carry components, configuration, exports and dependencies that nothing
  uses (UI-12, UI-13, UI-17, AU-14, MS-14, MS-19). Each one is code to read,
  upgrade and scan for vulnerabilities. Iteration 6 removed some of them.
- **The application layer reaches into the web layer.**
  `competence-profile-service`'s `CompetenceService` imports
  `org.springframework.web` or `org.springframework.http` types. The
  ArchUnit layer rules in osaan-core's `HexagonalArchitectureRules` check
  package dependencies only, so nothing stops it.
- **`appVersion: "latest"`** in `charts/osaan-app/Chart.yaml`. The chart
  deploys seven images with their own tags. `latest` there says nothing
  true and contradicts the repository's no-`latest` rule.
- **Unused ArgoCD components.** ArgoCD runs Dex (80 Mi requested) and the
  notifications controller (64 Mi) in `argocd/apps/argocd-app.yaml`. Nobody
  signs in through SSO, and no notification is configured. Together that
  is 144 Mi of the memory budget.
- **Docs that say otherwise.**
  - `docs/architecture.md` says osaan-ui uses "Server Components by
    default", but every page under `src/app` starts with `'use client'`.
  - The osaan-ui README's note on the ID token does not match what
    `lib/auth/tokens.ts` stores and uses (AR-11).
  - A realm URI in the docs or tests no longer matches the realm (PL-21).
    The review did not name the file, so it is located during this task.

## Scope

- No unused component, export, configuration key or dependency is left in
  either UI, osaan-core or the services. Each removal is listed in the PR
  with how it was found to be unused.
- An ArchUnit rule in osaan-core forbids `org.springframework.web..` and
  `org.springframework.http..` in every service's `application` and
  `domain` packages. The code it catches is moved to the API or
  infrastructure layer.
- `osaan-app`'s `Chart.yaml` has no `appVersion: latest`.
- ArgoCD runs without Dex and without the notifications controller, and
  the memory budget shrinks by their requests.
- The architecture doc and the READMEs say what the code does on these
  points.

## Constraints

- Runs last in the iteration, so it also finds what the other tasks leave
  unused.
- Unused code is found with the compilers' and linters' unused checks,
  `mvn dependency:analyze`, and a one-off `npx knip` run. No new tool is
  committed.
- Removing a component removes its tests with it. A test is kept only if
  it covers something still used.

## Open questions

**None.**

## Acceptance criteria

- [ ] The new ArchUnit rule fails on today's `CompetenceService` and passes
      after the move. `./mvnw -pl osaan-core,competence-profile-service -am
      test`
- [ ] `node scripts/memory-budget.mjs` reports 144 Mi less, and on k3d the
      `argocd` Application is Synced and Healthy without the Dex and
      notifications pods
- [ ] `make verify` passes, and `make cluster-verify` passes the smoke and
      both e2e workflows
