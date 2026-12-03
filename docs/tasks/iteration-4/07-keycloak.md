# Task 07: Keycloak 26.8, a realm that follows git, and real admin passwords

- **Status:** needs-refinement
- **Iteration:** [4](../iteration-4.md)
- **Covers:** DW-4

## Why

Keycloak and its operator run 26.6.1; 26.8.2 was the latest at
refinement. The realm comes from a `KeycloakRealmImport`, which the
operator applies only when it creates the realm: an edit in git syncs but
changes nothing (see [common failures](../../common-failures.md)). Its
import Job requests 1700 Mi
([iteration 1 closing notes](../iteration-1.md#closing-notes)). The two
client secrets are written in plain text in the realm file, and the admin
is the operator's generated temporary account; changing the Keycloak
admin passwords is an old TODO
([iteration 0 task 06](../iteration-0/06-todos-and-docs.md)).

## Scope

- The Keycloak operator and server 26.6 → 26.8 with the
  `upgrade-component` skill, Compose following.
- The realm is applied the way decided at refinement, so that an edit to
  it in git reaches the live realm without recreating the cluster; the
  common-failures row goes if it does.
- Client secrets and a permanent admin account come from
  [task 04](04-secrets.md)'s mechanism. The temporary bootstrap admin is
  removed.
- Users, roles, clients and redirect URIs stay as they are.

## Constraints

- Runs after [task 04](04-secrets.md) and
  [task 06](06-postgres-operator.md).

## Open questions

- Operator `KeycloakRealmImport`, or keycloak-config-cli applying the
  realm on every sync?

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` fails when a client secret or an
      admin password is written in plain text in the realm or Keycloak
      manifests
- [ ] With ArgoCD pointed at the branch, a changed redirect URI in git
      shows in the live realm (`kcadm.sh get clients`)
- [ ] Signing in to the Keycloak admin console with the temporary admin
      fails, and with the permanent one succeeds
- [ ] `make cluster-verify` passes the smoke and both e2e workflows,
      sign-in included
