# Task 15: Make Keycloak admin bootstrap resumable

- **Status:** in-progress
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-7

## Why

Project review S9. The bootstrap Job creates the permanent user, sets
its password, then grants admin privileges. A retry can get stuck
after a partial run because it tries to create an existing user or
treats a successful login as proof of admin permissions.

## Scope

- Reconcile account creation, password and role from each partial
  state.
- Verify the permanent admin's permissions before removing temporary
  administrators.

## Constraints

- Kept as written. The PO approved the review's verdicts on 2026-12-12: "Approve all".
- Existing healthy installations must still run bootstrap safely.
- Keep credentials out of logs.
- Each step of `ensure-admin.sh` checks its own state: the user is
  created only if missing, and the password and the `admin` role are set
  whenever the script signed in as a bootstrap admin. Only dev's realm
  sync runs it: staging's realm lives in the same Keycloak.

## Open questions

**None.**

## Acceptance criteria

- [ ] A Keycloak fixture models duplicate creation, credentials and
      admin permission checks. Bootstrap recovers after user creation
      and after password assignment, and reruns on a healthy instance
      without changing its account. Run
      `node --test scripts/keycloak-realm.test.mjs`.
- [ ] `make verify` is green.
