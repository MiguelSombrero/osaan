# E2E and smoke tests

These Playwright suites run against the [k3d stack](../README.md#kubernetes).
Testkube's normal workflows use the tests on `dev`. Run `make cluster-verify`
from the repository root to test working-tree changes with local app images
and Testkube workflows.
It disables the image-update TestTriggers until dev's images are back, so
dev's workflows do not run beside its own; `make cluster-reset` restores
them after a killed run.

| TestWorkflow | Coverage | Deployment update triggers |
|---|---|---|
| `cluster-smoke` | HTTP reachability of all ten gateway endpoints | `osaan-dev`, `istio-system`, `keycloak` |
| `osaan-ui-e2e` | Keycloak sign-in and the skill list in Chromium, Firefox and WebKit | `osaan-dev` |
| `osaan-admin-ui-e2e` | In the admin UI, in Chromium: an admin creates, finds and deletes a skill; a user without the role is refused the skills page | the two admin UI deployments in `osaan-dev` |

The admin tests have their own config, `playwright.admin.config.ts`, and
write to the shared dev database. Their skills are named `e2e-admin-…`, and
each run removes any that an earlier, failed run left behind.

## Run in Testkube

Use the `k3d-osaan-dev` kubectl context and the Testkube CLI.

```bash
testkube run testworkflow cluster-smoke --watch
testkube run testworkflow osaan-ui-e2e --watch
testkube run testworkflow osaan-admin-ui-e2e --watch
testkube get testworkflowexecution --testworkflow cluster-smoke
```

In-cluster tests reach the Istio gateway through its service DNS name.
Smoke tests set the virtual host and make HTTP requests directly, so they
need no browser. The workflows run one Playwright worker; Testkube sets
`CI`, and `--workers` in the manifest says it too. Smoke uses about 220 MiB.
`osaan-ui-e2e` uses about 1.2 GiB, more on a node's first run, and is limited
to 2 GiB; `osaan-admin-ui-e2e` uses about 560 MiB and is limited to 1 GiB.

## Run admin UI tests from the host

From the repository root, with the cluster running and the `*.local` hosts in
`/etc/hosts`:

```bash
cd e2e
npm ci
npx playwright install chromium
npx playwright test --config playwright.admin.config.ts
```

## Run smoke tests from the host

From the repository root, with the cluster running:

```bash
cd e2e
npm ci
export SMOKE_GW_HTTP=http://localhost:9080
export SMOKE_GW_HTTPS=https://localhost
npx playwright test --config playwright.smoke.config.ts
```
