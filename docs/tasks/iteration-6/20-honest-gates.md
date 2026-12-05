# Task 20: Gates and tests that catch what they claim

- **Status:** needs-refinement
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-5

## Why

Several checks pass when they should fail:

- **`make verify` skips the `scripts` component when its inputs change.**
  `scripts/verify.mjs:39-82` never selects `scripts` for the files its
  tests read: `keycloak/realms/osaan-realm.json` (`keycloak-realm.test`),
  `e2e/tests/smoke/smoke.spec.ts` (`gateway-routes.test`), the UI
  `.dockerignore` files and `nginx.conf.template` (`ui-images.test`), and
  `tracing.js` and `osaan-defaults.yaml` (`tracing.test`).
  `verify.test.mjs:189-191` pins that incomplete mapping. So a PR that
  renames a smoke host goes green, and the next unrelated PR fails for it.
- **The smoke test passes on 404.** `e2e/tests/smoke/smoke.spec.ts:66`
  asserts `toBeLessThan(500)`, and Istio answers 404 when no HTTPRoute
  matches. A deleted route stays green.
- **`make cluster-status` can pass without checking.**
  `scripts/cluster-status.mjs:97-98, 196-207` exits 0 when it could not
  check the mesh certificates (for example, when istioctl is missing).
- **One test renders the wrong chart.** `scripts/trust-bundle.test.mjs:18-21`
  renders osaan-admin-backend with `osaan-microservice`, but the
  ApplicationSet deploys it with `osaan-ui`.

And some tests break the project's own rule
([How we work](../README.md#how-we-work)), because they guard a removal,
restate one file, or read source as text:

- `tracing.test.mjs:26-41` ("nothing exports to a Zipkin endpoint", which
  greps every tracked file) and `49-60, 74-76`;
- `trust-bundle.test.mjs:78-86`;
- `postgres-tls.test.mjs:37-40`;
- `testkube-workflows.test.mjs:17-22`;
- `keycloak-realm.test.mjs:96-97`;
- competence-profile-service's `SkillEventProducerConfigTest`, which repeats
  `SkillCreatedEventProducerIT`;
- osaan-ui's `src/lib/__tests__/cn.test.ts`, which tests tailwind-merge
  itself.

## Scope

- `make verify` runs the `scripts` component on every change. It takes
  about 10 seconds plus a cached memory-budget run.
- The smoke test expects each endpoint's real status: 200, or the redirect
  it answers with, without following redirects.
- `make cluster-status` fails when anything is left unchecked.
- `trust-bundle.test` renders each app with the chart its ApplicationSet
  uses.
- The listed tests are deleted, or reworked into a check that two places
  agree. Each deletion is named in the PR with the reason.

## Constraints

- Runs last in the iteration, so it can also judge the tests the other
  tasks add.
- If [task 17](17-hardened-chart.md) has already merged the charts, the
  trust-bundle fix is already made: check it and note it.
- If the `scripts` component costs more than a minute in CI, stop and
  re-refine how it is selected.

## Open questions

**None.**

## Acceptance criteria

- [ ] `verify.test.mjs` asserts that a change to only
      `e2e/tests/smoke/smoke.spec.ts`, or only the realm JSON, selects
      `scripts`. It fails today. `node --test scripts/verify.test.mjs`
- [ ] A `cluster-status.test.mjs` case: an unchecked certificate makes it
      exit non-zero. It fails today. `node --test scripts/cluster-status.test.mjs`
- [ ] With one HTTPRoute removed on k3d (then restored), the smoke workflow
      fails; with all routes in place, `make cluster-verify` passes it
- [ ] `make verify` passes with the listed tests gone or reworked
