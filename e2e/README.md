# E2E and smoke tests

These Playwright suites run against the [k3d stack](../README.md#kubernetes).
Testkube's normal workflows use the tests on `dev`. Before a merge, CI runs the browser
tests [on the pull request](#run-on-a-pull-request).
`make cluster-verify` tests a change to deployed configuration, a Dockerfile or the
smoke tests with local app images and Testkube workflows. Its user UI run is in Chromium only, so a break in
Firefox or WebKit alone shows in the dev runs after the merge.
It disables the rollout TestTriggers until dev's images are back, so
dev's workflows do not run beside its own; `make cluster-reset` restores
them after a killed run.

| TestWorkflow | Coverage | Runs after a rollout in |
|---|---|---|
| `cluster-smoke` | HTTP reachability of all ten gateway endpoints | `osaan-dev`, `istio-system`, `keycloak` |
| `staging-smoke` | HTTP reachability of staging's hosts (`osaan.staging.test`, `admin.staging.test`, `mail.staging.test`) and its realm at Keycloak | `osaan-staging`, once per promotion or rollback |
| `osaan-ui-e2e` | In the user UI, in Chromium, Firefox and WebKit: Keycloak sign-in and sign-out, skill search, a saved competence and subscription, a manager's employee search, and the accessibility gate below | `osaan-dev` |
| `osaan-admin-ui-e2e` | In the admin UI, in Chromium: an admin creates, finds and deletes a skill; a user without the role is refused the skills page; the page and its script come compressed, with the security and cache headers; and the accessibility gate below | `osaan-dev` |

The user UI limits sign-in requests per client address (Better Auth's 3 per
10 seconds), and the runner is one address. The suite signs in `mikko`,
`petri`, `liisa` and `sari` once, in the `setup` project (`tests/osaan-ui.setup.ts`), and
each test reuses that session with `test.use({ storageState: authFile(user) })`.
Only the sign-out tests sign in themselves, as `liisa`, who signs in again at the end,
and `anna`, who has no saved session: the user UI holds one refresh token per user, so
signing out ends the user's other sessions once their access token (5 minutes) runs out. Every sign-in waits for a slot
(`tests/support/sign-in.ts`), which holds only within one worker, so
`playwright.config.ts` sets one worker for every run, with no flag.
`config-check/` runs that config on a fixture of two tests and fails if they overlap;
`make verify` runs it, and `node --test config-check/` runs it alone. `make cluster-verify` also runs
`scripts/check-client-address.mjs`, which checks through the gateway that the
limit counts per forwarded address.

`tests/osaan-ui-a11y.spec.ts` is the accessibility gate: an axe scan (WCAG 2.2
AA, 375 and 1280 px) and a reflow check at 320 px of every page and its main
states, in Chromium, and the main flows by keyboard alone in all three browsers.
A new page or state goes in its `scenes`; turning a rule off or excluding an
element needs the product owner's approval. The keyboard flows write as `sari`.

The admin UI has the same gate, in Chromium only: `tests/admin/admin-a11y.spec.ts` scans every
page and state (`scenes`) at 1280 and 375 px and checks the reflow at 320 px, and
`tests/admin/admin-keyboard.spec.ts` runs the skill flows by keyboard alone, failing when the
focused element is out of sight or looks the same focused or not. Both share the helpers in
`tests/support/` with the user UI's gate. A scene loads once and is resized, as the admin backend
allows a user 120 requests a minute.

A UI test fails on an uncaught exception in any page it opens. A spec therefore imports
`test` from `tests/support/test.ts`, not from `@playwright/test`; `config-check/` checks that.

Both UI suites write to the shared dev database, and each run removes what an
earlier, interrupted run of it left behind:

- The user UI tests give `petri` a competence in a skill no seeded profile
  has (`matlab`, `ruby` or `scala`, one per browser), so do not give `petri`
  those by hand. Their subscriptions are `mikko`'s and watch a catalog skill
  no other test uses (`cucumber`, `mocha` or `selenium`, one per browser). The
  test of a subscription of two skills gives `petri` ratings in a pair no
  profile has (`swift` and `svelte`, `angular` and `php`, `nginx` and `mysql`)
  and reads the mail in Mailpit. They check that `petri`'s other competences and
  `mikko`'s other subscriptions are as they were.
- The admin tests have their own config, `playwright.admin.config.ts`. Their
  skills are named `e2e-admin-…`.

Run `make verify COMPONENTS=e2e` from the repository root to type-check the
specs and list the tests in each Playwright configuration.

## Run against `make preview`

From the repository root, without the cluster:

```bash
make preview
(cd e2e && npm ci && npx playwright install chromium)
make e2e-preview ARGS="tests/osaan-ui-a11y.spec.ts -g 'find talent'"
make e2e-preview                                  # the whole user UI suite, about 7 minutes
make preview-stop
```

For the admin UI, start `make preview APP=osaan-admin-ui` and run
`make e2e-preview APP=osaan-admin-ui`. It leaves out `admin-delivery.spec.ts`, which
checks the deployed nginx.

Run the specs your change touches; CI runs the whole suites.

## Run on a pull request

The `browser` jobs of the `Verify` workflow run both suites in Chromium against
`make preview BUILT=true`, for a pull request that changes an app, `e2e/`, Compose
or the realm (`scripts/browser-suites.mjs` chooses). The user UI suite is split over
four runners, each with a stack of its own, so the one-worker rule above holds in each.
The required `verify-passed` check needs them, unless the change runs no suite. A failed job uploads the Playwright
report and the preview's logs as an artifact, kept for 7 days.

## Run in Testkube

Use the `k3d-osaan-dev` kubectl context and the Testkube CLI.

```bash
testkube run testworkflow cluster-smoke --watch
testkube run testworkflow osaan-ui-e2e --watch
testkube run testworkflow osaan-admin-ui-e2e --watch
testkube get testworkflowexecution --testworkflow cluster-smoke
```

A rollout in a trigger's namespace runs its workflows: in `osaan-dev` any change of a
Deployment's spec, so Helm values count too, elsewhere a new image
(`kubectl -n testkube logs deploy/testkube-api-server | grep 'matches trigger'`
shows the match). In `osaan-dev` one trigger runs all three, once per rollout:
the first update waits 210 seconds, as ArgoCD can pick up one merge's apps 3 minutes
apart, and the updates behind it are skipped while that run is active. A merge that changes
only `e2e/` (not its Markdown) makes CI rebuild `osaan-admin-backend`, whose new tag starts the run.
A rollout that arrives after the run began can fail it, and is not tested until the
next change: rerun the workflow. Claude Code and Codex sessions start with a
warning when a workflow's latest finished run failed. `make cluster-status` lists each workflow's
latest execution and fails when one failed, naming the run. `make test-report WORKFLOW=<name>`
downloads that execution's Playwright report and opens it
(`npx playwright show-report`; it needs `npm ci` in this directory and the
Testkube CLI).

In-cluster tests reach the Istio gateway through its service DNS name.
Smoke tests set the virtual host and make HTTP requests directly, so they
need no browser. The workflows run one Playwright worker; Testkube sets
`CI`, and `--workers` in the manifest says it too. Smoke uses about 220 MiB.
`osaan-ui-e2e` uses about 1.2 GiB, more on a node's first run, and is limited
to 2 GiB; `osaan-admin-ui-e2e` uses about 560 MiB and is limited to 1 GiB.

## Run user UI tests from the host

Use Node.js 26 for the host commands in this README.

From the repository root, with the cluster running and the `*.dev.test` hosts in
`/etc/hosts`:

```bash
cd e2e
npm ci
npx playwright install
npx playwright test
```

The tests run one at a time, as Testkube runs them (a `--workers` flag above 1 breaks the sign-in pacing). Add
`--project=chromium` (or `firefox`, `webkit`) to run one browser.

## Run admin UI tests from the host

From the repository root, with the cluster running and the `*.dev.test` hosts in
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
# The gateway certificate is signed by the cluster CA, which the smoke tests check it against
kubectl -n osaan-dev get configmap osaan-ca -o jsonpath='{.data.ca\.crt}' > "$TMPDIR/osaan-ca.crt"
export NODE_EXTRA_CA_CERTS="$TMPDIR/osaan-ca.crt"
npx playwright test --config playwright.smoke.config.ts
```
