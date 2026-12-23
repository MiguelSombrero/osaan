# osaan

Osaan is my hobby project for studying different aspects of fullstack development in microservice landscape.

**This project is not production ready! It is under slow development for hobby purposes.**

Osaan is a knowledge management system built on a microservice landscape. Project managers can search for employees with specific skill sets. Employees maintain competence profiles; managers can subscribe to skill-set criteria and receive email notifications when a matching profile is added; managers can add employees to teams and see easily overall competence of the team.

## Start here

- [Microservices](microservices/README.md) for local run, test and build commands.
- [Osaan Admin UI](ui/osaan-admin-ui/README.md) to manage skills.
- [Osaan UI](ui/osaan-ui/README.md) for competence profiles and subscriptions.
- [End-to-end and smoke tests](e2e/README.md) for Playwright and Testkube.
- [Architecture and deployment](docs/architecture.md) and the [modernization roadmap](docs/tasks/README.md).

## Local infrastructure

From the repository root:

```bash
make up      # PostgreSQL, RabbitMQ, Keycloak, Valkey and Mailpit
make down    # stop them
make clean   # stop them and remove their data
```

The apps run on the host from an IDE or with `npm run dev`. The infrastructure
versions match k3d and `make verify` checks the pins. The services share
PostgreSQL at `localhost:5432`, database `postgres`, user `postgres`, password
`osaan_pass`. A PostgreSQL 17 volume from an earlier checkout does not start under
18: run `make clean` once. The services create their tables with Flyway migrations
(`db/migration` in each service, the seed data in `V2`) and refuse a database whose
tables an earlier checkout made with `schema.sql`: run `make clean` once there too.

| Management UI | Address | Development login |
|---|---|---|
| Mailpit | [localhost:8025](http://localhost:8025) | |
| RabbitMQ | [localhost:15672](http://localhost:15672) | `guest` / `guest` |
| Keycloak | [localhost:8080](http://localhost:8080) | `admin` / `admin` |

### Preview

To look at a branch's user UI as it is built, run this from its checkout or
worktree (Java 25, Node 26, Docker):

```bash
make preview
```

It starts the infrastructure above in a Compose project of its own, the five
services built from that checkout and the user UI's dev server, all with
sign-in on, and returns once [localhost:3000](http://localhost:3000) is up.
Sign in with a [seeded account](#test-data). `make preview-stop` stops it and
removes its data, from any checkout; `make up`'s data is not touched.

```bash
make preview APP=osaan-admin-ui
```

serves the admin UI instead, alone, as its Express backend takes port 3000
too: skill-catalog-service, the backend with its sessions in the Compose
Valkey, and Vite's dev server at [localhost:5173](http://localhost:5173).
Sign in as `anna`. A change to the frontend shows at once; one to the
backend or the service needs `make preview-stop` and a new start.

`BUILT=true` with either serves the UI's production build instead of its dev
server, as the browser tests in CI do; a change then needs a new start.

One preview runs at a time, as the ports are fixed: it refuses to start while
one is taken, or while `make up`'s containers exist (`make down`). Logs are in
`~/.osaan/preview/`.

## Kubernetes

The full stack runs in k3d. Install Docker, k3d, kubectl and Helm (the setup
script installs ArgoCD with it, and nothing else), and SOPS to edit the secrets. Install the Testkube CLI to run the test
workflows.
Give Docker Desktop 20 GB of memory (Settings, Resources). The cluster's node
may use at most 16.5 GiB of it (`kubectl describe node` shows 16.9), which
leaves about 3 GiB for image builds and Testcontainers.
Put the age private key for the dev secrets in `~/.config/sops/age/keys.txt`.
If you use a separate key file, point `SOPS_AGE_KEY_FILE` at it.

Set Docker Hub credentials to authenticate image pulls in dev, staging
and Testkube. Without them the cluster pulls and polls anonymously,
within Docker Hub's rate limits. Replace the placeholders, then run this
from the repository root.

```bash
export DOCKERHUB_USERNAME=...
export DOCKERHUB_TOKEN=...

make setup-cluster
make cluster-status
```

Rerun `make setup-cluster` with updated credentials to refresh the pull
secrets. New Pods using the default ServiceAccount inherit its pull
secret reference.

The cluster runs the images CI publishes from `dev`, each at the commit tag
that `images.yaml` on the `osaan-dev-images` branch records for it. ArgoCD
reads the chart and values from `dev` and that file from the branch, so
`kubectl -n osaan-dev get deploy -o wide` names the commit each app runs.

`make setup-cluster` runs `./setup-cluster.sh`, which creates a one-node
cluster on a pinned k3s image and the context `k3d-osaan-dev`, installs ArgoCD
with its Helm chart, provides the age key and the Docker Hub credentials, and
applies the root application. Nothing else: ArgoCD manages itself and installs
every other component from [argocd/apps](argocd/apps/), one Application each,
at the version declared there. They converge in the order of their sync waves
in a few minutes; `make cluster-status` shows every Application Synced and
Healthy when they have, and names any workload whose Istio certificate has
expired. The script reuses an existing cluster. Run
`make delete-cluster` first to replace it. That also deletes the cluster's
volumes in `~/.osaan/k3d-storage`, the database included. The cluster
publishes ports 9080 and 443, its API port 6550, and Compose its ports on
`127.0.0.1` only; a cluster created before that keeps listening on every
interface until you run `make delete-cluster` and `make setup-cluster`. One exception on macOS:
Docker Desktop opens ports below 1024 on all interfaces whatever host address
is given, so `lsof` shows `*:443`. Another address that connects there is
reset and nothing is served. Add the gateway hosts to
`/etc/hosts`:

```text
127.0.0.1 admin.dev.test osaan.dev.test
127.0.0.1 grafana.dev.test mail.dev.test kiali.dev.test prometheus.dev.test rabbit.dev.test jaeger.dev.test
127.0.0.1 keycloak keycloak.dev.test argocd.dev.test
```

| UI | Address |
|---|---|
| Osaan | [osaan.dev.test](https://osaan.dev.test) |
| Osaan Admin | [admin.dev.test](https://admin.dev.test) |
| Keycloak | [keycloak.dev.test](https://keycloak.dev.test) |
| ArgoCD | [argocd.dev.test](https://argocd.dev.test) |
| Kiali | [kiali.dev.test:9080](http://kiali.dev.test:9080) |
| Grafana | [grafana.dev.test:9080](http://grafana.dev.test:9080) (`admin` and the password in `grafana.enc.yaml`: `sops decrypt environments/osaan-dev/secrets/grafana.enc.yaml`) |
| Jaeger | [jaeger.dev.test:9080](http://jaeger.dev.test:9080) |
| Prometheus | [prometheus.dev.test:9080](http://prometheus.dev.test:9080) |
| RabbitMQ | [rabbit.dev.test:9080](http://rabbit.dev.test:9080) |
| Mailpit | [mail.dev.test:9080](http://mail.dev.test:9080) |

### Staging

`osaan-staging` is a second environment in the same cluster. It runs the
release that `environments/osaan-staging/release.yaml` names: the apps of `apps.json`, the chart and dev's values at
the version's git tag, then
[staging's overlay](environments/osaan-staging/values/), and each image by the
digest of the release. The file does not exist until the first promotion
([Release](#release)), and until then no app runs in staging, only its platform.
It has its own PostgreSQL, RabbitMQ, Valkey, Mailpit,
waypoint and secrets, and an `osaan-staging` realm in the shared Keycloak, which
stays at `keycloak.dev.test`. Add its hosts to `/etc/hosts`:

```text
127.0.0.1 osaan.staging.test admin.staging.test mail.staging.test
```

| UI | Address |
|---|---|
| Osaan | [osaan.staging.test](https://osaan.staging.test) |
| Osaan Admin | [admin.staging.test](https://admin.staging.test) |
| Mailpit | [mail.staging.test:9080](http://mail.staging.test:9080) |

The seeded users are those of [Test data](#test-data), in the staging realm. They
and the database are seeded once and kept across promotions and rollbacks. To
reset them by hand, delete the database, which the services seed again when they
restart, and the realm, which `staging-keycloak-realm` creates and seeds again:

```bash
kubectl -n osaan-staging delete cluster.postgresql.cnpg.io osaan-db
kubectl -n osaan-staging rollout restart deploy
```

Then, in the [Keycloak console](https://keycloak.dev.test), choose the
`osaan-staging` realm, Realm settings, Action, Delete, and sync the
`staging-keycloak-realm` application.

### Cluster secrets

Every secret the platform and the apps read lives in git as a
[SOPS-encrypted file](environments/osaan-dev/secrets/) (age), and ArgoCD
decrypts it: its repo-server runs KSOPS, and the `secrets` application applies
the result. A changed value in git reaches the cluster on sync, with no script,
and the apps and Valkey that read it restart by themselves
([Reloader](argocd/apps/reloader-app.yaml)). Pods in other namespaces do not.
Only the Secret's `data` and `stringData` are encrypted, so a diff still shows
which secret and key changed.

Two things stay out of git. The age private key goes in
`~/.config/sops/age/keys.txt` (or wherever `SOPS_AGE_KEY_FILE` points), and
`setup-cluster.sh` puts it in the `argocd` namespace, where ArgoCD's
repo-server mounts it. The Docker Hub
credentials above are personal and are only ever environment variables.

Change a secret value (from the repository root; SOPS opens the decrypted file
in `$EDITOR` and encrypts it again on save):

```bash
sops edit environments/osaan-dev/secrets/secrets.enc.yaml
```

Add a secret in a new file:

```bash
cp environments/osaan-dev/secrets/secrets-template.yaml.example \
   environments/osaan-dev/secrets/secrets-template.yaml
# Fill in secrets-template.yaml; it is gitignored. Keep only the Secrets you add.
sops encrypt \
  --filename-override environments/osaan-dev/secrets/<name>.enc.yaml \
  environments/osaan-dev/secrets/secrets-template.yaml \
  > environments/osaan-dev/secrets/<name>.enc.yaml
rm environments/osaan-dev/secrets/secrets-template.yaml
```

Then list `./<name>.enc.yaml` under `files:` in
[ksops-generator.yaml](environments/osaan-dev/secrets/ksops-generator.yaml).
`make verify` fails on a Secret with data that is committed unencrypted and on
an encrypted file the generator does not list. The recipient is the age public
key in [.sops.yaml](.sops.yaml); a new key means `sops updatekeys` on each file.

ArgoCD's admin password is stored as its bcrypt hash, in
`argocd-secret.enc.yaml`; the template shows how to make the hash.

If ArgoCD cannot decrypt (the age key in the `argocd` namespace is wrong or
missing), the `secrets` application shows a `ComparisonError` and sync status
Unknown, the Secrets already in the cluster stay as they were, and
`make cluster-status` prints the error.

### Keycloak realm and admin

The `osaan` realm is a file in git,
[osaan-realm.yaml](environments/osaan-dev/keycloak-realm/osaan-realm.yaml),
and the `keycloak-realm` application applies it with
[keycloak-config-cli](https://github.com/adorsys/keycloak-config-cli) in a Job
after every sync: a changed redirect URI, role or user reaches the live realm
on sync. The tool only deletes what it created, so a user, role or client made
in the console stays; an edit made in the console to something the file
declares is overwritten. Client secrets are `$(env:NAME)` placeholders filled
from the `keycloak-realm-clients` secret, which holds the same values as the
UIs' `KEYCLOAK_CLIENT_SECRET`: change both secret files together
([the UI's](environments/osaan-dev/secrets/) and
[the realm's](environments/osaan-dev/keycloak-realm/client-secrets.enc.yaml)).
The realm's secret is part of the `keycloak-realm` application, so a change
syncs it and the Job writes the new value to Keycloak. The UI restarts by
itself the moment its own secret syncs, so a sign-in can fail until the Job
has run.

Keycloak's admin API gives a created user a random id, but the services find
a user's profile by the id the seed data names (`keycloak_id` in
[employee-service's seed migration](microservices/employee-service/src/main/resources/db/migration/V2__seed_employees.sql)).
The Job therefore creates the realm and imports the users of
[seeded-users.txt](environments/osaan-dev/keycloak-realm/seeded-users.txt)
with their ids before keycloak-config-cli runs, and on every sync a seeded user
with another id is deleted and imported again (its open sessions end once).
Add a seeded employee to that migration and to that file together. A migration
that Flyway has applied is never edited, so the new employee goes in a new
migration, and a cluster gets it on the next rollout.
keycloak-config-cli applies the realm file on every run (its checksum cache is
off), because a user imported again has none of the file's password, names and
roles until it does; it sets the seeded passwords again each time.

A cluster that ran before the ids matched keeps what the User UI stored under
the old ids. Better Auth holds an account per Keycloak id, and for a user who
signed in before it keeps using the old one, whose refresh token is dead: that
user's `/api/*` calls answer 401 right after signing in. Remove the old
accounts once (the seeded ids all start `a1b2c3d4-`):
`kubectl -n osaan-dev exec osaan-db-1 -c postgres -- psql -U postgres -d osaan-db -c "delete from auth.account where \"accountId\" not like 'a1b2c3d4-%'"`.
An `employees.keycloak_id` that no longer matches the seed's shows an empty
profile; set it back to the seed migration's value the same way.

The same Job replaces the operator's temporary admin with a permanent one.
Sign in to the [Keycloak console](https://keycloak.dev.test) as `admin` with the
password in `keycloak.enc.yaml` (`sops decrypt environments/osaan-dev/secrets/keycloak.enc.yaml`).
A changed admin password in that file does not change the live one: reset it
in the console first, or the Job cannot sign in and fails.

### Verify

Run `make verify` from the repository root with Node.js 26.13.1 or later in
the [Node 26 line](.node-version), Java 25, Docker and Helm available.
The Maven Wrapper supplies Maven. The gate runs
the local checks used in PR CI, including link validation for tracked,
hand-maintained Markdown. `make verify-changed`
checks the affected components, which is enough before pushing a branch that
changes only Markdown. `make verify COMPONENTS=scripts` runs the
repository script, documentation, Helm chart and GitOps layout checks.

Renovate opens dependency PRs against `dev` on Monday mornings Helsinki
time, with at most five open. It groups related updates and waits at least
three days after publication. Releases without a timestamp stay pending.
The `renovate` component validates `renovate.json` and runs a local
extraction with the pinned CLI when a file Renovate reads changes.
Run `make cluster-verify` on platform PRs and follow the
[upgrade procedure](.claude/skills/upgrade-component/SKILL.md) for major
updates. The maintainer reviews and merges the PRs. A security fix does not
wait for Monday or the three days.

A pull request also fails on a HIGH or CRITICAL vulnerability in a lockfile or
`pom.xml` that a newer version fixes. Run that check with
[Trivy](https://trivy.dev), which `make verify` does not need:

```bash
TRIVY_INCLUDE_DEV_DEPS=true trivy fs --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 .
```

For a transitive npm dependency, `npm update <package>` in that component often
is the fix. Trivy's findings for dependencies and images are in the
repository's Security tab: from every build on `dev`, and for the running
images weekly.

Run `make cluster-verify` to test changed application images against k3d.
Only a change to deployed configuration (`environments/`, `argocd/`, `charts/`,
`apps.json`), a Dockerfile or the smoke tests needs the cluster. For code in any
number of apps (lockfiles and `pom.xml` included) and for browser specs it says
that none is needed and touches nothing: run the specs with
[`make e2e-preview`](e2e/README.md#run-against-make-preview). A change to
Markdown alone need not run it.
The command removes superseded verification image tags from the host and checks for
at least 20% free Docker disk space before building, importing, and deploying.
If dev restoration fails, the command exits nonzero and names the remaining
actions. Restore any reported auto-sync changes and check that the affected
Deployments use their dev images before restoring paused TestTriggers with
`make cluster-reset`. Once the listed workloads release a retained image,
remove it with `docker exec k3d-osaan-dev-server-0 crictl rmi docker.io/<image>`.
See the [e2e README](e2e/README.md) for direct Testkube and Playwright runs.

#### Locks

Commands that would change the same Maven output or the same cluster do not
run together. `make verify` and `verify-changed`, `make build-services`,
`make mutation` (Java) and the build of `make preview` hold a Maven lock for
the worktree; builds in other worktrees run beside them. `make cluster-verify`
(a skipped run excepted), `make cluster-reset`, `make staging-rehearsal`,
`make setup-cluster` and `make delete-cluster` hold the one lock of the
cluster, for the whole machine. `make cluster-verify` of a service takes both.
The locks are files in `~/.osaan/locks`.

A command that finds a lock held exits at once without starting, and names the
owner: its command, branch or detached commit and process ID. Do other work and
try again; nothing waits or takes the lock over. If the owner has died after
`make cluster-verify` or `make staging-rehearsal` had started changing the cluster,
the next one exits and says to run `make cluster-reset`, which alone takes
the lock over and restores the cluster. Any other lock of a dead owner is replaced.

#### Prerequisites

`make doctor` checks, read-only, what `make verify` and `make cluster-verify`
need, and names each failure with the step it would stop and what to do next:
the tools and their versions (Node and Java as [`.node-version`](.node-version)
and `microservices/pom.xml` pin them, and the Node minor Renovate needs once
npm has cached it), the Docker daemon, the Docker disk of the k3d node and the Istio
workload certificates. It installs, cleans up and restarts nothing, and without a
cluster it reports the cluster checks as unchecked. It exits 1 when something failed.

`make verify` and `make cluster-verify` run the checks their selected work needs
before the first step: `make verify` the tools and, for the services, `admin-backend` and
`osaan-ui`, Docker; `make cluster-verify` the tools, Docker for a build and the
certificates. Listing, a run that needs no cluster, and CI (which declares its own
toolchain) run none. A finding stops the run only when a step it selected needs the
prerequisite: a missing or too old tool, an unreachable Docker daemon for container
tests, and an expired certificate on a workload of a selected app (or, when the tests
drive the browser, the ingress gateway or Keycloak). Every other expired certificate, and
every check that could not run or did not answer within its deadline (1.5 s for
`make verify`, 4.5 s for the cluster commands), is printed as a warning and the run goes
on. Low Docker disk is still checked at each stage of `make cluster-verify` that
needs the space, as the pruned tags free space first. An earlier failed Testkube run alone never stops a run, though it fails
`make cluster-status`.

Each probe that fires appends one line to the trial log, `~/.osaan/trial-log/trials.log`
(time, task, probe, branch, milliseconds, characters shown, conclusion; never command
output). `make trial-log FROM=2026-12-21 TO=2026-12-31` prints a date range, `TASK=10-12`
one task; the later trials of iteration 10 write to the same log.

#### Failed steps

When a step of `make verify` or `make cluster-verify` fails, the summary names the step,
where its output is kept (`~/.osaan/failed-steps`, the last 20, readable only by you), a
diagnosis and one next check. It names a [known failure](docs/common-failures.md)
only when this run's own evidence supports that one alone, with the cause status the log
gives it; otherwise it says what is missing. A 503 is diagnosed from the failed Testkube
execution, the gateway's log of that time and the state of routes, pods, namespaces and
certificates. These reads change nothing and end after 10 s, before `make cluster-verify`
restores the cluster. The kept output is raw: never paste it into a PR.

Each diagnosis appends a line to the trial log (`TASK=10-13`), and so does the first
passing rerun of the step: `confirmed` when the diagnosed cause is gone, `wrong` when
it is still there, `unconfirmed` when only the pass is known. CI diagnoses nothing.

### Mutation testing

`make mutation` changes the production code this branch changed against
`origin/dev` and reports the mutants that no test notices: file, line, the
mutation, and the tests that ran against it. [PIT](https://pitest.org) runs
the changed classes of each Maven module with that module's unit and slice
tests (never `*IT`), and [Stryker](https://stryker-mutator.io) the changed
files of `osaan-ui` and `osaan-admin-ui/frontend` with the Vitest files that
import them. Run `npm ci` in both UI projects first. It is report-only and in no
gate or CI job: [implement-task](.claude/skills/implement-task/SKILL.md) has
each survivor killed by a better test or justified in the PR. `BASE=<ref>`
compares with another base, and `TESTS='*ManageSkillsServiceTest'` limits PIT to
the matching test classes. The Node `scripts` and `osaan-admin-ui/backend`
are out of scope. What it selects is in `scripts/mutation-scope.mjs`; reports
go to `target/pit-reports/` and `reports/mutation/`.

### Release

A release names the images dev ran as one version, `vYYYY.MM.N` (N counts the
month's releases from 0), and does not rebuild them. Before starting it, run
`make cluster-status` and check that the dev runs of the candidate passed:
GitHub cannot see Testkube. Then start the Release workflow on `dev` (Actions,
Release, Run workflow), leaving the commit empty for the newest commit that
`osaan-dev-images` records, or naming an older recorded one. The plan appears in
the run's summary; approve the `release` Environment to go on.

The workflow refuses a candidate whose Build run did not succeed or whose
images are not all in the registry, and stops on a fixable HIGH or CRITICAL
finding in any image (fix it, or accept it with a reason and an expiry in
[.trivyignore](.trivyignore)). It then tags each image with the version, signs
it with keyless cosign, creates the git tag and a GitHub Release with notes
from the merged PRs, and opens a pull request that sets
`environments/osaan-staging/release.yaml` to the version and the digests. Check
a signature with the command below; Docker Hub can take minutes to list a new one:

```bash
cosign verify --certificate-identity-regexp '^https://github.com/<owner>/osaan/\.github/workflows/release\.yml@' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com <user>/<image>@<digest>
```

A pull request that changes the workflow or `scripts/release.mjs` runs the same
plan and scan as a dry run, which publishes nothing and needs no approval. An
image built before BuildKit attestations were added has no SBOM or provenance
and is refused: run the Build workflow on `dev` once, which rebuilds every
image, and release the commit it records.

### Promotion and rollback

Before merging the release's pull request, rehearse it on staging and report the
result in the pull request: check out its branch, or name it, and run

```bash
make staging-rehearsal BRANCH=release/<version>
```

It needs the branch pushed and staging on dev's release, and takes a few
minutes. It pauses `osaan-apps` and the staging smoke trigger, dumps staging's
database, writes marker data (two skills, a competence of `petri`) and signs
in to both UIs with the previous release running, then points staging at the
branch, which updates it the way the merge will. While the skill consumer is
down it sends a skill-deleted event straight to the broker. It checks that
the Flyway histories show no failed migration, that the marker data is
readable, that the event was processed once the consumer was back, and that
both sessions survived. It then points staging back at dev, checks the data
and sessions again on the previous release, now on the new schema, and runs
`staging-smoke`. Whatever fails, staging is put back, the database from the
dump when a migration ran, and the marker data removed; seeded data is never
touched. A passing run leaves the release's migrations applied, which the
merge would apply anyway. If it is interrupted hard, `make cluster-reset`
restores `osaan-apps` and so the ApplicationSet. After a failed restore or an
interrupt the summary lists what is still changed; a database dump that could
not be restored is kept, with its path and restore command. With no newer
release to promote, `BASE_BRANCH=<a pushed branch whose release.yaml names an
earlier release>` makes staging follow that branch first, standing in for dev.

Merging the release's pull request promotes staging. A rollback is a pull
request that sets `environments/osaan-staging/release.yaml` to an earlier
release's version and digests (copy them from that release's pull request, or
`git revert` the promotion); the earlier release must be one that contains
staging's files, v2026.12.1 or later. When the file changes, `make verify`
fails the pull request unless the file is its release's (`scripts/check-release.mjs`,
which reads the tag from the remote): it names exactly the apps of the tag's
`apps.json`, the tag holds the chart and every value file staging reads, and each
digest is what the image's version tag resolves to (an anonymous registry `HEAD`,
which does not count against Docker Hub's pull limit).

Once ArgoCD has changed the images, one `staging-smoke` run checks the staging
hosts, 90 seconds after the first image update so that every Deployment has
rolled out. `make cluster-status` shows staging's Applications and that run
with the rest.

## Test data

The following AI generated users are seeded for local development. Each user's username is also their password.

### Users

| Name            | Username | Role          | Profile type        |
| --------------- | -------- | ------------- | ------------------- |
| Anna Korhonen   | `anna`   | ADMIN         | Backend generalist  |
| Mikko Virtanen  | `mikko`  | MANAGER, USER | Frontend/UX         |
| Liisa Laine     | `liisa`  | USER          | Full-stack frontend |
| Jari Mäkinen    | `jari`   | USER          | Backend senior      |
| Sari Niemi      | `sari`   | MANAGER, USER | Data/analytics      |
| Aleksi Järvinen | `aleksi` | USER          | Full-stack senior   |
| Kaisa Hautamäki | `kaisa`  | USER          | Frontend specialist |
| Timo Heikkinen  | `timo`   | USER          | DevOps/platform     |
| Emilia Salonen  | `emilia` | USER          | Java backend        |
| Petri Leinonen  | `petri`  | USER          | Tech lead           |

### Competence profiles

| Employee        | Skills (rating 1–5)                                                                                                                                                                     |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Anna Korhonen   | Java·3, TypeScript·4, PostgreSQL·3, Docker·2, Agile·4, Communication·3, Leadership·2                                                                                                    |
| Mikko Virtanen  | Python·2, JavaScript·4, UX Design·5, React·4, TypeScript·3, CSS·4, HTML·5, Tailwind CSS·3, Communication·4, Mentoring·3                                                                 |
| Liisa Laine     | Java·1, Python·2, JavaScript·3, UX Design·4, React·5, TypeScript·4, CSS·5, HTML·4, Tailwind CSS·4, Jest·3, Cypress·3, Agile·4                                                           |
| Jari Mäkinen    | Java·4, Python·3, SQL·4, PostgreSQL·5, Redis·3, Docker·4, Kubernetes·3, Agile·5, Scrum·4, TDD·3, Code Review·4, Problem Solving·5                                                       |
| Sari Niemi      | Python·4, R·3, SQL·5, PostgreSQL·4, Elasticsearch·3, Docker·2, Agile·3, Communication·4, Leadership·3, Critical Thinking·5, Problem Solving·4, Adaptability·3                           |
| Aleksi Järvinen | Java·5, JavaScript·4, TypeScript·5, React·4, Node.js·3, SQL·4, PostgreSQL·3, Docker·5, Kubernetes·4, GitHub Actions·4, Agile·4, TDD·4, Code Review·3, Teamwork·4, Problem Solving·4     |
| Kaisa Hautamäki | JavaScript·5, TypeScript·4, React·5, Vue.js·3, CSS·5, HTML·5, Sass·4, Tailwind CSS·4, Jest·4, Cypress·3, Webpack·3, Vite·4, UX Design·4, Agile·3, Communication·5                       |
| Timo Heikkinen  | Java·2, Docker·5, Kubernetes·5, Helm·4, Terraform·4, Ansible·3, Jenkins·4, GitLab CI·5, GitHub Actions·4, ArgoCD·4, Prometheus·4, Grafana·4, AWS·4, Azure·3, Agile·3                    |
| Emilia Salonen  | Java·5, Kotlin·4, SQL·4, PostgreSQL·4, Redis·3, Kafka·4, RabbitMQ·3, Docker·4, Agile·4, Scrum·4, TDD·5, JUnit·5, Mockito·4, Problem Solving·5, Communication·3                          |
| Petri Leinonen  | Java·4, JavaScript·3, Python·2, TypeScript·3, SQL·4, Docker·4, Kubernetes·3, AWS·4, Agile·5, Scrum·5, Leadership·5, Mentoring·5, Code Review·5, Pair Programming·4, Critical Thinking·4 |

Java appears in 7 employees with ratings 1–5, making it especially useful for testing search and filtering scenarios.

Local runs and dev also seed, once, a year of example rating changes: `liisa` (Java, React), `jari`
(Python, Docker), `aleksi` (Java) and `timo` (Java). Staging has none.

### Projects

Local runs and dev seed two example projects once. Staging has none: its realm gives its users other
subjects. Nobody is allocated over 100% over all projects, and `kaisa` and `timo` are at exactly 100%.

| Project   | Owner   | People                                     |
| --------- | ------- | ------------------------------------------ |
| Project A | `mikko` | `jari` 100%, `kaisa` 80%, `timo` 50%       |
| Project B | `sari`  | `kaisa` 20%, `timo` 50%                    |

A deleted example does not come back when the service restarts.
