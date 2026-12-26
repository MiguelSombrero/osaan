# Osaan Architecture

The system's shape and its main decisions, within the budget that
`scripts/check-architecture-doc.mjs` enforces. Details live next to what they
describe ([where details live](#where-details-live)).

## System overview

Osaan is a knowledge management system. Employees keep competence profiles
(skills rated 1–5), project managers search for employees with a skill set,
managers subscribe to skill criteria and get an email when a profile newly
meets one, users add skills the catalog lacks and admins approve them. A hobby
and study project.

Quality goals, in order:

1. Every change is verified locally and in CI before it reaches the cluster.
2. Git declares everything the cluster runs, and the cluster can be rebuilt from it.
3. The whole stack fits one laptop's k3d node.

```mermaid
flowchart TB
  kc[Keycloak] & vk[(Valkey)] --- ui & admin
  ui["osaan-ui<br/>Next.js, route handlers"] -->|REST| Services
  admin["osaan-admin-ui<br/>React SPA, Express"] -->|REST| cat
  subgraph Services
    prof[competence-profile-service] -->|REST| emp[employee-service] & cat[skill-catalog-service]
    match[competence-matching-service] -->|REST| cat
  end
  cat & prof -.->|events| mq[[RabbitMQ]] -.-> prof & match
  Services --> pg[(PostgreSQL)]
  match -->|SMTP| mail[Mailpit]
```

## Building blocks

### Microservices

Java and Spring Boot in one Maven reactor under `microservices/`, each service
hexagonal ([layout](../microservices/CLAUDE.md)).

| Service | Responsibility | Owns |
|---|---|---|
| `osaan-core` | Shared library: security, configuration, error contract | — |
| employee-service | Employees, their name and email taken from their own token | `employees` |
| skill-catalog-service | The skill catalog, which users add to and admins approve, cached in Valkey | `skills` |
| competence-profile-service | Employees' rated competences and how each rating has changed | `competences`, `competence_rating_history` |
| competence-matching-service | Managers' subscriptions and their notification emails | `subscriptions` |
| project-service | Manager-owned projects, their people, allocations and demands | `projects`, `project_members`, `demands`, `demand_competences` |

### UIs

| UI | For | Stack | Calls |
|---|---|---|---|
| `ui/osaan-ui` | USER, MANAGER: profiles, search, subscriptions | Next.js App Router, Better Auth, TanStack Query, Tailwind | All five services |
| `ui/osaan-admin-ui` | ADMIN: the skill catalog | React SPA (Vite, MUI, TanStack Query), Express | skill-catalog-service |

### Platform

| Component | Role |
|---|---|
| Keycloak | OAuth2 sign-in; the services validate its tokens |
| PostgreSQL (CloudNativePG) | One database; osaan-ui's accounts in schema `auth` |
| RabbitMQ | Domain events |
| Valkey | UI sessions, the skill cache |
| Istio (ambient) | mTLS, ingress, HTTP telemetry |
| OpenTelemetry Collector, Jaeger, Loki, Prometheus, Grafana | Traces, logs, metrics |
| ArgoCD, cert-manager, trust-manager, Testkube | Delivery, certificates, in-cluster tests |
| Reloader | Restarts the apps and Valkey when a Secret they read changes |
| Mailpit | Catches the notification emails |

## Integration

Synchronous calls, REST with the caller's token:

| Caller | Calls | For |
|---|---|---|
| competence-profile-service | employee-service, skill-catalog-service | The profile's employee and the skills it rates |
| competence-matching-service | skill-catalog-service | The skill id of a new subscription |
| project-service | employee-service, skill-catalog-service, competence-profile-service | The names of its people and of a demand's skills; who has a demand's competences, for its teams |

Events on RabbitMQ; `osaan-core`'s test jar holds one example message per
event, the contract both sides are tested against:

| Event | Producer | Consumers | Effect |
|---|---|---|---|
| `CompetenceRatedEvent` | competence-profile-service | competence-matching-service | Emails each subscriber once for subscriptions newly met by the save |
| `SkillDeletedEvent` | skill-catalog-service | competence-profile-service, competence-matching-service | Deletes the skill's competences and subscriptions |

### Sign-in failures

Both backends-for-frontends answer these alike, as `application/problem+json`
with the `type` and `title` in [`ui/auth-problems.json`](../ui/auth-problems.json),
which both test suites read. No session, or a refresh Keycloak refuses: 401, the
session is ended and the UI signs the user in (the admin backend's `/api/user`
says `authenticated: false` instead). The session or its renewal cannot be
checked right now: 503 with `Retry-After`, the session is kept and the UI says to
try again. A signed-in user without the role: 404.

## Deployment

```mermaid
flowchart LR
  pr[Pull request] -->|Verify workflow| dev[dev]
  dev -->|build workflow:<br/>changed images| hub[("Docker Hub<br/>:commit sha")]
  dev -->|build workflow:<br/>their tags| tags["images.yaml on<br/>osaan-dev-images"]
  dev -->|"argocd/, charts/,<br/>environments/"| argo[ArgoCD]
  tags --> argo
  argo -->|sync| k3d["k3d, namespace osaan-dev"]
  hub -->|pull| k3d
```

`setup-cluster.sh` creates the cluster and installs ArgoCD, the age key and
the root application; ArgoCD installs everything else, in sync waves.

## Key decisions

| Decision | Rejected | Why |
|---|---|---|
| Hexagonal services: ports keep domain logic free of frameworks and I/O | Layered services | Rules testable in isolation |
| One Maven reactor; services build `osaan-core` from the same checkout | Publishing `osaan-core` | No library release or package credentials |
| One layered Dockerfile over the jar Maven built | Buildpacks, Jib | Plain; an unchanged layer keeps its digest |
| Each service migrates its own tables with Flyway, own history table | A schema and role per service | Enough for one shared database |
| Projects live in project-service | Storing projects with employees | Project ownership and cross-project allocation limits share one database boundary |
| project-service computes a demand's teams from ratings competence-profile-service lists | Computing them in competence-profile-service | The order needs the members and allocations project-service owns |
| Locks on the project and on the person hold the 100% limit | Check the sum, then write; serializable transactions | Managers who cannot see each other's projects take turns on the person |
| Shared settings in `osaan-core`, environment variables for differences | Env files; per-service copies | One way to set a value, no drift |
| A backend for each frontend | Browsers calling services | No service exposed, token handling in one place |
| Apps call Keycloak at its Service; tokens keep the public issuer | Through the ingress gateway | The gateway is for browsers |
| Orval generates API types, clients, hooks and mocks from the services' specs | openapi-generator; hand-written wrappers | Nothing hand-written drifts from the spec |
| Every error is `application/problem+json`, tested against the spec, through to the browser | Per-controller annotations; an own osaan-ui error body | One error contract |
| Domain events on RabbitMQ with broker confirms | REST callbacks | Publishers do not depend on consumers' availability |
| A rated competence is published best effort after the save | An outbox | A missed email costs less than an outbox |
| A deleted skill is cleaned up by `SkillDeletedEvent`, or when next read; a project's demand only the latter | Refusing to delete a skill in use; a lock across services | The catalog need not ask its users |
| A subscription keeps its owner's email, written from their token | Resolving it when sending | Event handlers hold no token |
| One rated event per save carries final skills and previous ratings for changes, with a two-second publish budget | Waiting for each rating's confirm | The matcher can compare profiles in any event order and the request waits at most two seconds |
| An example message per event, tested on both sides | A test running both services | End to end is k3d's to cover |
| k3d is the only full-stack runtime; Compose has infrastructure at k3d's versions | A full Compose deployment | It drifted and doubled upgrades |
| ArgoCD owns every component, itself included; the script only bootstraps | CI deploying; the script installing | No cluster credentials in CI, one owner each |
| Images tagged with the commit, recorded on `osaan-dev-images`; a release adds a `vYYYY.MM.N` tag at the same digest and signs it | ArgoCD Image Updater; rebuilding at release | Git names what runs; a release is what dev ran |
| Staging is a namespace of the k3d cluster, with its own platform and a realm in the shared Keycloak | A second cluster; a Keycloak of its own | A cluster needs 6 GiB more, Keycloak 0.6 |
| `charts/` defaults, `environments/<env>/` values, `argocd/` resources, two AppProjects | Values beside charts; `default` project | New environments touch no chart; no Application deploys anywhere |
| One hardened app chart for all seven workloads | A chart per kind | Two charts drifted into copies |
| A fixable HIGH or CRITICAL dependency CVE fails the pull request; image findings only report | Failing image builds | A base image's CVE must not block an unrelated fix |
| `apps.json` lists each app once for ArgoCD, scripts and CI, with `buildOnly` while preparing deployment | Lists kept in step by tests | A missed list showed only after merge |
| SOPS and age secrets in git, decrypted by ArgoCD with KSOPS | Plaintext; External Secrets; a SOPS operator | A changed secret reaches the cluster on sync |
| Reloader restarts what reads a changed Secret | A hash in the chart; restarting by hand | The chart never sees SOPS or operator values |
| keycloak-config-cli applies the realm from git after every sync | The operator's realm import | It imported once and asked 1700 Mi |
| CloudNativePG runs PostgreSQL | CrunchyData PGO | Secrets stay in their namespace; rollouts can be followed |
| Workloads request what they use; `make verify` caps requests at 75% of the node | No reserve | Random OOM kills |
| Istio ambient mode, one waypoint, Gateway API ingress | Sidecars; Istio's `Gateway` | 64 Mi per pod; Gateway API preferred |
| One OpenTelemetry Collector to Jaeger and Loki | Exporting from each producer | A new backend changes one place |
| Better Auth: opaque cookie; each session's Keycloak tokens encrypted beside it in Valkey | NextAuth; tokens in a cookie; one set per user | Maintained, refreshes, revocable; a sign-out ends one browser's |
| One cluster CA from trust-manager; every TLS client verifies, PostgreSQL included | Disabling checks; CA in SOPS; CloudNativePG's CA | One CA, no key in git |

## Where details live

| Need | Read |
|---|---|
| How to run and test a part | Its README |
| Conventions an agent needs while editing | That part's `CLAUDE.md` |
| Why a line of configuration is as it is | The comment on that line |
| A decision's history | Its task file under `docs/tasks/` and its commits |
| A failure seen before | [docs/common-failures.md](common-failures.md) |
