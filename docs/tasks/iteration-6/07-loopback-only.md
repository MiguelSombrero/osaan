# Task 07: Nothing on the workstation listens beyond loopback

- **Status:** needs-refinement
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-6

## Why

`setup-cluster.sh:66-67` publishes k3d's load balancer as
`-p '9080:80@loadbalancer' -p '443:443@loadbalancer'`, which binds every
interface. Through those ports the gateway serves Kiali, Prometheus,
RabbitMQ, Mailpit, Jaeger, ArgoCD, Keycloak and both UIs for any `Host`
header.

Kiali runs with `auth.strategy: anonymous` and without `view_only_mode`
(`argocd/apps/istio-addons-app.yaml:170-171`), so it can create, edit and
delete Istio and Gateway API resources. `docker-compose.yaml` binds only
Keycloak to `127.0.0.1` ("Loopback only"); PostgreSQL (with the committed
password `osaan_pass`), Valkey without a password, RabbitMQ and Mailpit
listen on all interfaces.

So anyone on the same Wi-Fi can open `http://<mac-ip>:9080` with
`Host: kiali.local` and change mesh routing, read every mail in Mailpit,
sign in to the admin UI as anna/anna, or read and write the Compose
database.

## Scope

- k3d's published ports and every Compose port bind `127.0.0.1` only.
  `/etc/hosts` already points the `*.local` names at `127.0.0.1`, so
  nothing else changes for the user.
- Kiali is view-only.
- The root README's Kubernetes section says that an existing cluster keeps
  its old bindings until `make delete-cluster` and `make setup-cluster`.

## Constraints

- The test is a rule every published port must follow, checked across
  `setup-cluster.sh` and `docker-compose.yaml`, extending the existing
  `setup-cluster.test.mjs` and `check-compose-versions` checks rather than
  adding a new script.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test in `scripts` fails when any k3d `-p` or Compose `ports:` entry
      lacks a `127.0.0.1:` host address. It fails today.
      `node --test scripts/*.test.mjs`
- [ ] On a re-created cluster, `lsof -iTCP -sTCP:LISTEN -P` shows 9080 and
      443 on `127.0.0.1` only, Kiali offers no edit actions, and
      `make cluster-verify` passes the smoke workflow
- [ ] `make up` after the change shows every Compose port on `127.0.0.1`,
      and `make verify` passes
