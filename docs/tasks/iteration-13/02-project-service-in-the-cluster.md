# Task 02: The project service in the cluster

- **Status:** needs-refinement
- **Iteration:** [13](../iteration-13.md)
- **Covers:** DW-5

## Why

If [task 01](01-projects-and-owners.md) makes projects a service of their
own, it is the first app added since `apps.json` became the registry, and
the first added while staging runs a release that lacks it. Iteration 11
dropped two findings for exactly this moment ("whoever adds one fixes it
then"):

- The staging rehearsal's database check looks for a Flyway table of every
  service in `dev`'s `apps.json`, so it fails while `dev` has a service that
  staging's release lacks.
- The memory budget counts staging's apps from `dev`'s `apps.json`, not from
  the release staging runs.

If task 01 puts projects in an existing service, this task is dropped.

## Scope

- The service is built, published and deployed to `osaan-dev` like the other
  four: registry entry, values, database access, mesh, traces, logs and
  metrics.
- osaan-ui's backend can reach it, in the cluster and on `make preview`.
- Adding it disturbs no other app. The registry entry both makes CI build
  the image and makes ArgoCD deploy it, so there is a moment when ArgoCD
  knows the app and no image of it exists.
- The two findings above are fixed: the rehearsal passes while `dev` has a
  service the current release lacks, and the budget counts the apps staging
  really runs, or a stated reason says why counting `dev`'s is safer.
- Staging gets the service with the next release, and nothing before it.

## Constraints

- [Task 01](01-projects-and-owners.md) has merged.
- Values never ship with or before the image they need
  ([CLAUDE.md](../../../CLAUDE.md)), so osaan-ui's address for the service
  may come in a later PR than the code that reads it.
- Only CI writes to `osaan-dev-images`.
- Declared requests stay within 75% of the node
  (`scripts/memory-budget.mjs`).

## Open questions

1. **Does this task include a release to staging?** Recommended: no. It
   proves the rehearsal, and the PO decides when to cut a release.
2. **Is the memory acceptable?** With the service in both environments about
   91% of the request budget is used, and by today's measure of 260 to 290
   Mi per service the node's real use goes from 82% to about 86%.
   Recommended: accept it. The alternative is to put projects in an existing
   service (task 01, question 1).
3. **What proves it works in the cluster before a page uses it?**
   `cluster-smoke` checks only the gateway's addresses, and no service has
   one. Recommended: its readiness in `make cluster-status` and one traced
   request now, and the e2e tests of [task 04](04-projects-page.md) after
   that. The alternative is an e2e test that calls the API directly.

## Acceptance criteria

- [ ] `make cluster-verify` deploys the service from this branch, and the
      smoke and e2e workflows pass.
- [ ] `make cluster-status` shows every Application Synced and Healthy with
      the new one in its list, with ArgoCD pointed at the branch.
- [ ] A test with a service in `dev`'s `apps.json` that the release lacks
      shows the rehearsal's database check passes and the budget counts
      staging as decided, with `make verify COMPONENTS=scripts`. Both differ
      on `dev` today.
- [ ] `make trace` shows a request to the service with its log lines.
- [ ] `make verify` is green, the memory budget included.
