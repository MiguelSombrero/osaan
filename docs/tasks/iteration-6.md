# Iteration 6 — Code review fixes

Goal: the defects and quality issues from the whole-repository code review
of 2026-12-05 are fixed. Roles are enforced where the data lives, data
survives restarts, notifications fire on real changes, errors mean what
they say, and the delivery path cannot deploy the wrong thing. Feature work
then starts from a codebase that behaves as its docs say.

## Done when

- **DW-1:** Access matches the roles. A USER gets 404 from talent search
  and subscriptions, at the services' callers and on the pages. ADMIN has
  manager access in both the services and osaan-ui. A non-admin in the
  admin UI sees a 404 page. No BFF path parameter reaches a service path
  outside its route. Actuator answers only health and metrics, and
  employee-service takes identity from the token.
- **DW-2:** Data and notifications are right. Each service's schema and
  seeds are Flyway migrations applied once, and a restart after a user
  deletes and re-adds a seeded competence starts cleanly. A subscriber is
  emailed exactly when a competence newly meets their minimum rating, by
  POST or PATCH, never about their own competence. Talent search matches
  the exact skill. Subscriptions refer to catalog skills, and deleting a
  skill removes its subscriptions.
- **DW-3:** Errors keep their meaning. Every service failure reaches the
  osaan-ui browser with its real status as ProblemDetail. Services never
  put internal messages in a response. Every service-to-service and
  BFF-to-service call has a timeout, and an outage shows as an error, not
  as an empty result.
- **DW-4:** The BFFs are thin and checked. The admin backend is one
  allowlisted streaming proxy that shuts down cleanly on SIGTERM.
  osaan-ui's routes no longer carry a meaningless employee id. A
  BFF-to-service call that no longer matches the service's committed spec
  fails `make verify`.
- **DW-5:** Delivery cannot deploy the wrong thing. `dev` requires
  `verify-passed` on an up-to-date branch, and the images branch's ruleset
  is active. A recorded image tag never moves to an older commit, and a
  failed build leg never drops the others' tags. `make verify` runs the
  `scripts` component on every change, and the smoke test fails on a
  missing route. The UI images build natively on both architectures.
- **DW-6:** The platform is safe to leave running. The cluster CA lives 10
  years and keeps its key, and `make cluster-status` reports a certificate
  that is not ready or expires within 30 days. Nothing the workstation runs
  listens beyond loopback. Every Osaan pod runs from one hardened chart
  and restarts when its configuration changes.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-6/01-merge-gate.md) | `verify-passed` required on `dev`, and the images branch protected | done |
| [02](iteration-6/02-flyway.md) | Flyway migrations per service, seeds applied once | done |
| [03](iteration-6/03-bff-path-parameters.md) | BFF path parameters cannot escape their route | done |
| [04](iteration-6/04-admin-ui-safety.md) | Admin UI: confirmed deletes, recovery from an expired sign-in, 404 for non-admins | done |
| [05](iteration-6/05-cluster-ca.md) | A cluster CA that outlives the cluster | done |
| [06](iteration-6/06-image-tag-order.md) | Image tags never go backwards and are never lost | done |
| [07](iteration-6/07-loopback-only.md) | Nothing on the workstation listens beyond loopback | done |
| [08](iteration-6/08-manager-roles.md) | Manager-only features enforced, from one shared security configuration | done |
| [09](iteration-6/09-exact-skill-search.md) | Talent search finds the exact skill | done |
| [10](iteration-6/10-error-statuses.md) | Errors keep their status and meaning end to end | done |
| [11](iteration-6/11-competence-notifications.md) | Subscribers notified exactly when a competence newly meets their minimum | done |
| [12](iteration-6/12-in-cluster-surfaces.md) | Actuator, employee creation and token audience locked down | done |
| [13](iteration-6/13-admin-bff-proxy.md) | Admin backend as one allowlisted streaming proxy | done |
| [14](iteration-6/14-osaan-ui-bff.md) | osaan-ui routes without a fake employee id, and complete translations | done |
| [15](iteration-6/15-subscriptions-by-skill-id.md) | Subscriptions refer to catalog skills, and follow deletions and identity changes | done |
| [16](iteration-6/16-bounded-calls.md) | Service calls bounded in time and batched | done |
| [17](iteration-6/17-hardened-chart.md) | One hardened app chart that restarts pods on configuration change | done |
| [18](iteration-6/18-native-image-builds.md) | Image builds on native runners with a layer cache | done |
| [19](iteration-6/19-bff-contract-check.md) | osaan-ui's calls to the services checked against their specs | done |
| [20](iteration-6/20-honest-gates.md) | Gates and tests that catch what they claim | done |

The review classified the tasks with MoSCoW. MUST (a vulnerability, data
loss, a broken feature, or a defect the first feature would hit): 01–06
and 08–11. SHOULD (a real gain in robustness, security or
maintainability): 07 and 12–20. The COULD findings are held for
[iteration 7](iteration-7.md).

**Order.** Tasks that edit the same files go one after another:

1. Independent, first: 01, 02, 03, 04, 05, 06, 07.
2. Then 08 (every `SecurityConfig`), 09, and 10 (after 03, which touches
   the same route handlers).
3. Then 11 (after 09; both change `CompetenceService`), 12 (after 08),
   13 (after 03 and 04), and 14 (after 10).
4. Then 15 (after 11), 16 (after 09 and 11), 17 (after 12), and 18
   (after 06; both change `build.yml`).
5. Last, 19 (after 14) and 20, so it covers the tests the others add.

**Data may be reset.** Decided by the PO at refinement: "Since we are in
development, we may clear the DB and cache every time our task needs. So
we don't have to migrate data yet, just clear the old data or the whole
volumes. Seeded data is seeded anyway again so we lost nothing
important." No task writes a data migration. A task that changes a schema
or a message contract resets the osaan-dev database or Valkey instead,
and says so in its PR. Other sessions share the cluster, so check that no
`cluster-verify` is running before wiping anything.

## Closing notes

The `Done when` criteria were run on `dev` (`cf2036d`) on 2026-12-06, on a
cluster deleted and created again. `make verify` passed every component.
Smoke and the admin e2e passed, and the osaan-ui e2e passed 40 tests with
one flaky: a Firefox wait for the sign-in, which passed on retry.

- **Seen running:** the actuator answering only health and metrics (DW-1);
  a restart of every service after a seeded competence was deleted and
  added again, with the Flyway histories unchanged, and the e2e mail test
  (DW-2); the admin backend stopping in 2 s, and a renamed spec parameter
  failing the type-check (DW-4); the branch rules, both architectures of the
  UI images, and the smoke test failing on a deleted route (DW-5); the CA
  valid until 2036, the loopback ports and the hardened pods (DW-6).
- **Shown by tests only:** DW-3, and the rest of the other criteria.
- **DW-3:** a service's 4xx reaches the browser unchanged; its 5xx arrives
  as 502 or 503, as task 10 decided.
- **DW-6:** Docker Desktop for Mac still listens on `*:443`, which the PO
  accepted in task 07.

On 2026-12-06 the PO saw these results and closed the iteration ("Yes, as
proposed"). The findings the tasks left were decided so:

- A changed Secret restarts no pod: a task in [iteration 7](iteration-7.md)
  (Reloader).
- `osaan-dev` only warns on Pod Security `restricted`: a task in
  iteration 7.
- The admin backend's sign-in routes are not rate limited: a task in
  iteration 7.
- osaan-ui's dialog has no accessible name: added to
  [iteration 7 task 04](iteration-7/04-accessibility-translation.md).
- The publish-and-wait-for-confirm code is repeated in three services.
  Dropped: sharing it would add AMQP and Stream dependencies to
  `osaan-core`.
- A subscription's notification address is as current as its owner's last
  visit to the subscriptions page (task 15). Kept: it is a Key decision in
  [architecture](../architecture.md).
- Task 02 turned on Flyway's baseline-on-migrate against its own constraint,
  because the four histories share one schema. Kept.

