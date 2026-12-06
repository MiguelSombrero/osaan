# Osaan Architecture

## System Overview

Osaan is a knowledge management system built on a microservice landscape. Project managers can search for employees with specific skill sets. Employees maintain competence profiles; managers can subscribe to skill-set criteria and receive email notifications when a matching profile is added.

```
osaan-ui (Next.js)        osaan-admin-ui (React SPA)
        │                           │
        │ (Next.js API routes)      │ (Express proxy)
        └──────────┬────────────────┘
                   │ REST
     ┌─────────────┴──────────────────────┐
     │           Microservices            │
     │  employee-service                  │
     │  skill-catalog-service             │
     │  competence-profile-service        │
     │  competence-matching-service       │
     └───────┬──────────────┬────────────┘
             │ REST         │ RabbitMQ events
        PostgreSQL       RabbitMQ
```

Authentication flows through Keycloak (OAuth2) for all services and UIs.

---

## Microservices

Java 25, Spring Boot 4, Maven. Base package: `com.github.miguelsombrero.osaan.<service>`.

| Component | Purpose |
|-----------|---------|
| osaan-core | Shared library: security, OAuth2, AOP — not a deployable service |
| employee-service | Employee data management |
| skill-catalog-service | Skill library |
| competence-profile-service | Employee competence profiles |
| competence-matching-service | Subscription matching and email notifications |

### Pattern: DDD + Hexagonal Architecture

The services use ports and adapters (hexagonal architecture) to separate
business logic from the framework and external systems:

```
api/            REST controllers, request/response DTOs, API mappers
application/    Port interfaces, application services
domain/         Entities, value objects, domain repository interfaces
infrastructure/ Driven adapters — persistence, cache, client, config
```

Business rules live in the domain. Application services coordinate use
cases, and controllers and infrastructure adapters handle I/O. The
competence-profile-service is still converging on this layout. See
[iteration 1 task 08](tasks/iteration-1/08-competence-profile-hexagonal.md).

---

## Admin UI (`ui/osaan-admin-ui/`)

For ADMIN role: manage skills and employees.

- React + TypeScript SPA (Vite) + Node/Express backend proxy
- MUI + Emotion for components; TanStack Query for server state; URL search params and component state for UI state
- Orval generates types, the fetch client, TanStack Query hooks and MSW handlers from skill-catalog-service's OpenAPI specs — committed, never hand-edited, regenerated with `npm run generate:client`
- i18next for all UI text; MSW for mock API in development

---

## User UI (`ui/osaan-ui/`)

For USER and MANAGER roles: browse skills and manage competence profiles.

- Next.js 16 App Router with React 19
- Server Components by default; Client Components marked with `'use client'`
- Next.js API routes proxy requests to backend microservices (avoids CORS, centralises auth)
- Better Auth + Keycloak for OAuth2 authentication: sessions in Valkey, accounts and Keycloak tokens in PostgreSQL's `auth` schema
- TanStack Query for client-side data fetching; Tailwind CSS for styling; i18next for text

---

## Platform Dependencies

| Dependency | Purpose |
|------------|---------|
| Keycloak 26 | OAuth2 / IAM |
| PostgreSQL 18 | Persistent storage (one database shared by the services; the User UI's accounts in the `auth` schema) |
| RabbitMQ 4 | Domain event messaging (Spring Cloud Stream) |
| Redis / Valkey | Session storage (both UIs) |
| Istio 1.32, ambient mode | Service mesh and Gateway API ingress (Kubernetes only) |
| OpenTelemetry Collector, Jaeger, Loki | Traces (OTLP, to Jaeger) and pod logs (to Loki, read in Grafana); Kubernetes only |
| Mailpit | Catches the mail the competence-matching service sends; API at `/api/v1/messages` |
| Prometheus + Grafana | Metrics and monitoring (Kubernetes only) |

## Build and deployment

The [Verify workflow](../.github/workflows/verify.yml) runs the same checks
as `make verify` on PRs to `dev`. On push to `dev`, the
[build workflow](../.github/workflows/build.yml) builds and pushes the service
and UI images of every app whose last change is newer than the commit
recorded for it (below), and a manual run builds all. Java services and UI
frontends run their tests before publication. Images
target amd64 and arm64 and carry the commit SHA as their only tag. Each UI
image is built for each architecture on a runner of that architecture
(`ubuntu-24.04-arm` for arm64, free for a public repository), so nothing runs
under an emulator, with its layers cached in the GitHub Actions cache; a last
job joins the two into one manifest under the tag. The service images need no
emulator either: their Dockerfile has no `RUN` in the final stage.
Publication uses `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`. A last job then
commits each pushed image's tag to `images.yaml` on the `osaan-dev-images`
branch with `GITHUB_TOKEN`; it is the only job with write access. Each build
leg that pushed an image leaves a mark for it, so a failed leg costs only its
own app, and the next run builds that app again. Builds reach the job in any
order: the script moves a tag only to a commit that descends from the
recorded one, and a retry on a rejected push keeps every build's tag.

The [bootstrap script](../setup-cluster.sh) creates the k3d cluster on a
pinned k3s image, installs ArgoCD with its Helm chart, puts the age key (and,
when given, the Docker Hub pull credentials) in the cluster and applies the
[root ArgoCD application](../argocd/app-of-apps.yaml). It installs nothing
else, and `make verify` fails if it does. Setup commands and credentials are in
the [root README](../README.md#kubernetes).

The root application watches [argocd](../argocd/) on `dev` (its
[projects](../argocd/projects/) and [apps](../argocd/apps/)) with auto-sync,
prune and self-heal. Every platform component is one Application in the
`platform` project that declares its pinned version and memory requests: ArgoCD
itself (it adopts the release the script installed), cert-manager, Istio's base
chart, the Gateway API CRDs and the CoreDNS override come first (−2); then
Istiod, the CNI node agent, ztunnel, trust-manager, the secrets and the
three operators (−1); followed by the platform resources (the waypoint
among them), the Gateway and its routes, Testkube, Valkey and observability
(0); and the UI
and microservice ApplicationSets and Testkube workflows (1). The root
application only waits for a wave when a child Application's health is its
own, which the ArgoCD Application's values set. The Istiod application's Helm
values carry mesh logging, tracing and sampling configuration.

The two Osaan ApplicationSets read `images.yaml` from the `osaan-dev-images`
branch with a git files generator and pass each app's tag to its chart as
`image.tag`; the chart and values come from `dev`. A new tag on the branch is
an ordinary Git change that ArgoCD rolls out, so `kubectl` shows the commit
each app runs, and a recreated application starts from the tag recorded, not
from whatever is newest. Bootstrap creates a Docker Hub pull secret for `osaan-dev` and `testkube` when
credentials are supplied.

---

## Key decisions

**One Maven reactor for the backend.** The shared parent manages Java
dependencies and test plugins. Each service builds with the `osaan-core`
sources from the same checkout, which removes the separate library
publication and GitHub Packages credentials from the build.

**One layered Dockerfile for the services.**
[`microservices/Dockerfile`](../microservices/Dockerfile) takes the jar
Maven has already built, splits it into Spring Boot's layers on a JRE and
runs it as a non-root user. Fixed timestamps in CI keep the digest of an
unchanged layer, so a code change ships only the application. Cloud Native
Buildpacks and Jib were rejected in favour of a plain Dockerfile. There is
no JVM AOT cache yet: its training run would need a database while the
image builds.

**k3d is the only full-stack runtime.** `docker-compose.yaml` runs only the
shared infrastructure that IDE and `npm run dev` work needs, at the versions
the k3d files declare, which `scripts/check-compose-versions.mjs` enforces.
A second full deployment in Compose had drifted from k3d and doubled
upgrade work, so it was removed.

**Each service migrates its own tables with Flyway.** A service's
`db/migration` holds plain SQL: `V1` creates its tables and a later version
seeds the test data once, so a restart never brings back a row a user
deleted. Every service keeps its history in its own table
(`flyway_<service>`) in the shared `public` schema, so the histories never see
each other and one service's rollout never waits on another's. A schema per
service with its own database role was rejected as more setup than a hobby
project's one database needs.

**Hexagonal services.** Ports keep domain logic independent of Spring,
database, HTTP and messaging adapters. A conventional layered design with
the business logic calling framework and persistence types directly was
rejected because those dependencies make rules harder to test in isolation.

**One shape of configuration for every service.** `osaan-core` ships the
settings the services share, each service imports them, and environment
variables set what differs between environments, with defaults that suit
k3d. One `local` profile covers IDE runs against Compose. Env files and a
copy of the shared settings in each service were rejected: the first adds a
second way to set a value, and the copies drift apart. The same arrangement applies
to service security. osaan-core configures the filter chains and role
hierarchy while each service declares its own route rules.

**Images are tagged with the commit and the tags live on a branch of their
own.** CI commits each image's commit-SHA tag to `images.yaml` on
`osaan-dev-images`, which holds nothing else, with the workflow's
`GITHUB_TOKEN`; `dev` keeps its pull-request-only ruleset with no bypass.
Nothing follows `latest`, so git names what the cluster runs and a rollback is
a revert on that branch. Rejected: ArgoCD Image Updater, which wrote digests
into the cluster only and, with `newest-build` on SHA tags, would spend Docker
Hub pulls its own documentation advises against; and a GitHub App that could
bypass the `dev` ruleset, which costs more setup than a branch with its own
ruleset (no deletion, no force push). The Applications read the file through
a git files generator in their ApplicationSets: a second source with
`ref: images` on the branch was rejected because ArgoCD (3.3 to 3.6) refuses a
source that references another revision of the repository it renders from.

**A backend for each frontend.** The admin UI uses an Express proxy, and
the user UI uses Next.js route handlers. Both handle user sessions and
present APIs shaped for their own UI. Direct browser calls to every service
were rejected because they would expose each service to the browser and
spread token handling and CORS configuration across the stack.

**Frontend API code is generated from the services' OpenAPI specs.** Orval
generates the types, a `fetch` client, TanStack Query hooks and MSW handlers
with Faker data from the specs the services commit, and the output is
committed and checked for drift. One hand-written mutator per UI sets the
base path and turns ProblemDetail responses into errors. The admin UI moved
first; osaan-ui followed in [iteration 3](tasks/iteration-3.md). osaan-ui's
browser calls its Next.js routes, whose paths and errors differ from the
services', so an explicit mapping (`orval/mapping.ts`) turns each consumed
service operation into the route that serves it, and Orval generates from
that. Moving the Next.js routes to the service paths was rejected: the
browser contract would then follow the services' versioning.
openapi-generator's `typescript-axios` clients were rejected: they needed a
Java tool at build time, and the wrappers, hooks and mock handlers around
them were written by hand and drifted from the spec. The route handlers'
calls to the services are generated too, from the unchanged service specs
(a second Orval target with a mutator over `fetchWithAuth`), so renaming a
parameter in a service spec fails osaan-ui's type-check at the handler that
still sends the old name. A test matching hand-written calls against the
spec was rejected: it checks the same agreement, but after the fact.

**The exported spec is a tested contract.** Every service answers every
error, a rejected token included, with `application/problem+json`.
`osaan-core` documents that once for all services, and tests compare the
exports with fixed rules and with real responses. osaan-ui's Next.js routes
answer the same way: a service's 4xx keeps its status, a rejected token is the
sign-in 401, a 5xx or an unreachable service is 502 or 503, and no service
text or stack trace reaches the browser (a `{error, details}` body of their
own was rejected, so there is one contract from service to screen). Annotating each error on
each controller was rejected: that is how the exports came to describe errors
with the success schema.

**RabbitMQ for domain events.** Spring Cloud Stream publishes events such
as a competence being rated so interested services can react independently of the
request that changed the data. Synchronous REST callbacks were rejected for
these notifications because they would couple the publisher's success to
every consumer's availability. A producer declares its consumers' queues and
waits for the broker to confirm each event, so none is dropped silently.

**A rated competence is announced best effort.** competence-profile-service
saves a competence, then publishes `CompetenceRatedEvent` with the previous and
the new rating, once for each competence that is new or changed, from POST and
PATCH alike. competence-matching-service emails the subscribers whose minimum
the change newly meets, and not the employee's own. If the publish fails the
save still succeeds and the lost event is logged at ERROR; an outbox was
rejected because a missed notification costs less than the table, the relay
and the duplicates they add.

**A deleted skill is cleaned up by event.** skill-catalog-service deletes
the skill and then publishes `SkillDeletedEvent`, and
competence-profile-service and competence-matching-service remove the
competences and subscriptions that refer to it. Until then a read leaves out
a competence or subscription whose skill the catalog answers with 404. Refusing to delete a skill in use was rejected because the catalog
would have to ask the services that use it. There is no outbox: if the
cache eviction or the publish fails after the delete, the request fails and
the rows stay until the skill is deleted again.

**A subscription refers to a skill by id, and its email follows the token.**
Creating one checks the id with one call to skill-catalog-service, and a
rated event is matched on the id without a call. The employee's name and email
are written from the caller's token whenever the caller reads their own
employee record, and a subscription's email whenever its owner lists or
creates subscriptions: a token is the only source of the current address,
and a user's own requests are the only place one arrives. Resolving the
address when a notification is sent was rejected: no event handler holds a
token, so it would need a Keycloak service account and a secret per service.

**An example message is the event contract.** `osaan-core`'s test jar holds
one example message per event, payload and headers. The producer
is tested to publish it and the consumer to handle it, each against its own
RabbitMQ container. A test module that runs both services together was
rejected: the end-to-end flow is k3d's to cover.

**GitOps with ArgoCD.** The cluster reconciles applications and image
digests declared in Git. Direct deployments from CI were rejected because
CI would need cluster credentials and live changes could drift from the
repository without reconciliation.

**Charts, environments and ArgoCD resources have one place each.** `charts/`
holds reusable charts with environment-neutral defaults only;
`environments/<env>/` holds what one environment adds (an app's Helm values,
the platform, gateway and Testkube manifests, the encrypted secrets); `argocd/`
holds every ArgoCD resource, and nothing else is a Kubernetes manifest the
root application reads. Two AppProjects replace `default`: `osaan` allows only
this repository and the `osaan-dev` namespace and no cluster-scoped kind, and
`platform` allows the add-ons' chart repositories, their namespaces and the
cluster-scoped kinds they install. `make verify` fails when any of that is
broken. Values files next to each chart were rejected: a second environment
would have to edit the chart directories. Keeping `default` was rejected: any
Application could then deploy anything from any repository to any namespace.

**One app chart, hardened by default.** All seven Osaan workloads deploy
from `charts/osaan-app`, with optional blocks for what only some need (a
Postgres or Redis password, a RabbitMQ login, an app Secret, extra writable
paths). What the apps of one kind share lives once in
`environments/osaan-dev/app-defaults/`, listed before the app's own values
file. The chart's defaults are the restricted Pod Security profile and a
read-only root filesystem with an `emptyDir` per path an app writes, so a new
values file cannot forget them, and a checksum of the ConfigMap in the pod
template restarts a pod whose configuration changed. Two charts (services and
UIs) were rejected: they had drifted into near copies, and every fix had to be
made twice.

**SOPS and age for secrets, decrypted by ArgoCD.** Git records every secret
as a SOPS-encrypted manifest (age), and ArgoCD's repo-server decrypts it with
KSOPS, so a changed value in git reaches the cluster on sync and one mechanism
serves the platform and the apps. The age key, and the Docker Hub credentials
that are personal, are the only inputs kept outside git; `setup-cluster.sh`
provides them. Plaintext secrets in Git were rejected because everyone with
repository access could read them. Applying the decrypted file once from the
setup script was rejected: a changed value needed the script again. External
Secrets with a local OpenBao, and a SOPS operator, were rejected as a second
system to run for one cluster's few secrets.

**ArgoCD owns every component, the script only bootstraps it.**
`setup-cluster.sh` creates the cluster and installs ArgoCD, reading its chart
version and values from the `argocd` Application, which then adopts the release
and manages ArgoCD itself. Every other component is one Application at a pinned
version: Helm charts from their official repositories, and for the Keycloak and RabbitMQ operators, which publish no chart,
a Kustomize remote resource pinned to the release tag. A fresh cluster
converges through sync waves, the Applications' retries and
`SkipDryRunOnMissingResource`, with no second install. Rejected: OLM, which cost
700 Mi for two operators; vendored copies of the release manifests, which
drift from their tags; and the script installing the components, which gave
Istio two owners and left an upgrade to a script run on a running cluster.

**keycloak-config-cli applies the realm, in a Job after every sync.** The
Keycloak operator's `KeycloakRealmImport` imports a realm only when it creates
it, so an edit in git synced and changed nothing, and its import Job requested
1700 Mi. A PostSync Job now runs keycloak-config-cli with the realm file, so
git is the source of the realm, and the same Job replaces the operator's
temporary admin with a permanent one whose password is a SOPS secret. The
operator's own client resources (`KeycloakOIDCClient`) were rejected: they
cover clients, not roles and users, and the realm would have had two owners.

**CloudNativePG runs PostgreSQL.** The operator replaced CrunchyData PGO. PGO's
next major was a migration of its own, its Patroni StatefulSet could not be
followed with `kubectl rollout status`, and the credentials it generated lived
in `osaan-dev`, so External Secrets copied them to Keycloak's namespace. The
`osaan-db` Cluster takes both users' passwords from SOPS secrets like every
other secret, the services connect to its read-write service `osaan-db-rw`,
and its pods stay outside the sidecar mesh. Keeping PGO at 6.0 was rejected
for the same migration cost without those gains.

**The cluster schedules against the memory it has.** The k3d node is limited
to 16.5 GiB of Docker's 20, reserves 2 GiB for k3s itself, evicts pods about
1 GiB before that limit, and every workload requests about what it uses. Test
pods have a lower priority than everything else. `make verify` renders every
Application and fails when the memory they request passes 75% of what the node
can allocate (`scripts/memory-budget.mjs`, which reads the node's size from
`setup-cluster.sh`), or when a long-running container requests none; the
remaining quarter is for the test runs and for use above the requests. Leaving
the node to report all of Docker's memory was rejected: nothing was ever held
back, and the kernel killed processes at random.

**Istio for the k3d mesh.** Istio supplies host-based ingress, TLS routing
and service telemetry using a shared configuration. A standalone ingress
controller was rejected because mesh traffic policy and service-level
tracing would then require separate mechanisms.

**Istio in ambient mode, with the Gateway API.** The pods of `osaan-dev` are
in the ambient mesh: istio-cni and ztunnel give them mTLS at L4, and one
waypoint serves the Osaan services (their Services carry
`istio.io/use-waypoint`) for HTTP telemetry and traces, while the database,
cache and broker stay on ztunnel. Ingress
is one Gateway API `Gateway` with a listener and an `HTTPRoute` per host, which
Istio provisions into the `istio-ingressgateway` Deployment. Sidecars were
rejected: they cost 64 Mi per pod and a `Sidecar` resource to keep that down,
and their 24-hour certificates stopped renewing while the Mac slept. Istio's
own `Gateway` and `VirtualService` were rejected because Istio now documents
the Gateway API as its preferred way. Workload certificates live seven days,
and `make cluster-status` names the workload of any that has expired.

**Traces and logs through one OpenTelemetry Collector.** The services, both
UI backends and the mesh's proxies (through Istio's Telemetry API) send traces
as OTLP to one Collector, which forwards them to Jaeger; the same Collector
tails the pod logs of `osaan-dev` and `keycloak` and sends them to Loki, which
keeps a day of them in a single process and which Grafana queries. Exporting
straight from each producer to Jaeger was rejected: the next backend would
change every producer. VictoriaLogs and no aggregation were rejected at
refinement. Everything speaks W3C trace context, so Zipkin and B3 are gone.

**Better Auth with Valkey sessions and PostgreSQL accounts.** The User UI
signs in through Keycloak with Better Auth's Generic OAuth plugin. The
browser holds only an opaque session cookie. The session is in Valkey
(through `redis.ts`, so a Valkey that is away reads as signed out and never
hangs a request), and the account, with the Keycloak access, refresh and ID
tokens encrypted by the app secret, is in PostgreSQL's own `auth` schema,
which the app creates and migrates at startup under an advisory lock. Where
Valkey is off (a local run) the sessions go to PostgreSQL. The server renews
an expired access token itself, once at a time per account, and tells a
refresh grant Keycloak rejected (sign in again) from a Keycloak that did not
answer (a retryable 503, the session kept). NextAuth 4 was rejected: it is
in maintenance and had no refresh logic, its provider tokens shared one
Valkey key per Keycloak subject, and without Valkey it put them in a chunked
cookie. NextAuth 5 was rejected for being in beta. Keycloak's tokens in an
encrypted cookie (Better Auth's stateless mode) were rejected: they outgrow
the cookie limit and cannot be revoked.

**One cluster CA, published by trust-manager.** cert-manager's CA signs the
gateway certificate that Keycloak is served with. trust-manager copies that CA
into `osaan-dev` as one ConfigMap (`osaan-ca`): a PEM that both
UI backends read through `NODE_EXTRA_CA_CERTS`, and a PKCS12 truststore that
the services read as their Java truststore. Every Keycloak call is verified.
`NODE_TLS_REJECT_UNAUTHORIZED=0` was rejected, because it turned off
certificate checks for every outbound call of the process, not for Keycloak
alone. A fixed CA kept in SOPS was rejected: its private key would sit
in git, and every namespace that needs it would get a copy by hand.
The CA lives 10 years and keeps its private key when it is re-issued
(`rotationPolicy: Never`): the services read their truststore once, at startup,
and nothing reloads it, so a CA with a new key would split the cluster into
pods that trust the old one and pods that trust the new one. cert-manager's
default 90-day CA with a new key at each renewal was rejected for that reason.

**PostgreSQL's certificate comes from the same CA, and every client verifies
it.** cert-manager issues `osaan-db`'s server certificate (`osaan-db-server-cert`)
from that CA, and the CloudNativePG Cluster serves it, so the Bundle already
covers it. The services connect with `sslmode=verify-full` and pgjdbc's
`DefaultJavaSSLFactory`, which reads the JVM's truststore (pgjdbc's own
`sslrootcert` default, a file in the user's home, would need a second copy of
the CA). The User UI's pool checks the certificate and the host name against
what `NODE_EXTRA_CA_CERTS` adds. The Cluster refuses a connection without TLS.
CloudNativePG's own self-generated CA was rejected: a second CA to distribute
to every client.
