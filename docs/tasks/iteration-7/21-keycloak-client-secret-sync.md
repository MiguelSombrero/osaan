# Task 21: A changed client secret reaches Keycloak on sync

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-8

## Why

A finding of [task 15](15-reloader.md), not a review finding. A UI's
Keycloak client secret is in two Secrets: the UI's own and
`keycloak-realm-clients`, which the `keycloak-realm` Application's PostSync
Job writes to Keycloak. A change to the Secrets alone changes nothing that
Application declares, so ArgoCD does not sync it and the Job does not run.
Reloader now restarts the UI at once with the new value, which Keycloak
refuses until someone syncs `keycloak-realm` by hand.

Checked on k3d on 2026-12-08: a synced change of a SOPS Secret left the
`keycloak-realm-sync` Job as it was.

## Scope

- A changed client secret in git reaches Keycloak with no manual step.

## Constraints

**None.**

## Open questions

Not swept yet.

## Acceptance criteria

- [ ] On k3d, changing a UI's client secret in both SOPS files and letting
      ArgoCD sync leaves sign-in to that UI working:
      `testkube run testworkflow cluster-smoke --watch` and the UI's e2e
      workflow pass. The values are reverted afterwards.
- [ ] `make verify` passes
