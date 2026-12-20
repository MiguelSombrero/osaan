# Task 02: The project service in the cluster

- **Status:** needs-refinement
- **Iteration:** [13](../iteration-13.md)
- **Covers:** DW-5

## Why

The new service from [task 01](01-projects-and-owners.md) is the first app
added since `apps.json` became the registry. Staging still runs a
release that lacks it. Iteration 11
dropped two findings for exactly this moment ("whoever adds one fixes it
then"):

- The staging rehearsal's database check looks for a Flyway table of every
  service in `dev`'s `apps.json`, so it fails while `dev` has a service that
  staging's release lacks.
- The memory budget counts staging's apps from `dev`'s `apps.json`, not from
  the release staging runs.

## Scope

- Enable the registry entry for dev deployment and future releases.
  Provide values, database access, mesh connectivity, traces, logs and
  metrics as for the other four services.
- osaan-ui's backend can reach it, in the cluster and on `make preview`.
- Enable deployment only once CI has recorded the first image from task 01.
  A missing tag must never produce a broken Application or block another
  service from syncing.
- Check Flyway histories for the services in each rehearsed release.
  Require a new service’s table after upgrade, allow its absence before
  upgrade and preserve migration checks through rollback.
- Staging gets the service with the next release, and nothing before it.

## Constraints

- [Task 01](01-projects-and-owners.md) has merged and its tag is available.
  Use the shared chart, register preview ports and verify both local and
  cluster settings. Keep osaan-ui working before it consumes the API.
- Values never ship with or before the image they need
  ([CLAUDE.md](../../../CLAUDE.md)), so osaan-ui's address for the service
  may come in a later PR than the code that reads it.
- Only CI writes to `osaan-dev-images`.
- Declared requests stay within 75% of the node
  (`scripts/memory-budget.mjs`).
- Reserve 288 Mi in each environment now, including the future staging
  pod so promotion cannot exhaust the budget. At refinement this leaves
  952 Mi of 10,288 Mi. Recheck actual node use during verification.
- Rehearse upgrade and rollback between existing releases. No release or
  promotion here. Use a traced request for proof before the UI exists.

## Open questions

**None.**

## Acceptance criteria

- [ ] With ArgoCD pointed at the branch and the first tag available,
      `make cluster-verify` deploys the local image and the smoke and e2e
      workflows pass. Restore dev after the branch checks.
- [ ] `make cluster-status` shows every Application Synced and Healthy with
      the new one in its list, with ArgoCD pointed at the branch.
- [ ] A test with a service in `dev`'s `apps.json` that the release lacks
      passes before upgrade and fails if a target service lacks its history
      after upgrade. Run `make verify COMPONENTS=scripts`.
- [ ] `make staging-rehearsal BASE_BRANCH=<older> BRANCH=<newer>` passes
      with branches naming two existing releases without project-service,
      including rollback and restoration of the original staging release.
- [ ] With `make preview`, an authenticated project list request from
      the UI host succeeds. Run `make preview-stop` afterwards.
- [ ] `make trace ID=<traceId>` shows an authenticated project list
      request in dev with its log lines.
- [ ] `make verify` is green, the memory budget included.
