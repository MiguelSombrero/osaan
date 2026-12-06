# Task 10: Platform small fixes

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-6

## Why

Review findings PL-18, PL-20, PL-22, PL-23 and PL-26, checked on
2026-12-06. The review bundled them with PL-25, UI-9, AR-12 and MS-17,
which the PO split off at refinement ("Four tasks") as tasks
[11](11-app-registry.md), [12](12-bff-session-contract.md) and
[13](13-skill-delete-races.md):

- **The `secrets` Application has no retry**
  (`argocd/apps/secrets-app.yaml`). Its KSOPS decryption fails if the age
  key or a CRD is not ready yet, which is common on a fresh cluster. It then
  waits for the next refresh, while every app that reads a Secret
  crash-loops. The other platform Applications retry with backoff.
- **Values can ship before the image they need.** ArgoCD takes chart and
  values from the tip of `dev` at once, but an image tag only after CI has
  built it and recorded it on `osaan-dev-images`. A PR that adds an
  environment variable or a probe path, together with the code that reads
  it, deploys the values onto the old image for several minutes, or for
  good if the build fails. No rule says how to ship such a change.
- **One Valkey user for everything.** `argocd/apps/valkey-app.yaml` declares
  only `default` with `~* &* +@all`. osaan-ui's sessions, the admin
  backend's sessions and skill-catalog's cache share one password and can
  read and delete each other's keys.
- **`make delete-cluster` leaves the volumes.** `setup-cluster.sh` mounts
  `~/.osaan/k3d-storage` into every node for local-path volumes, and
  `delete-cluster` only runs `k3d cluster delete`. The next `make
  setup-cluster` mounts the old PostgreSQL and RabbitMQ data, whose
  passwords and certificates no longer match the new secrets.
- **`check-secrets` parses YAML with regular expressions**
  (`scripts/check-secrets.mjs`: `documents`, `field`, `nested`). A Secret
  written as flow-style YAML, with a quoted key, or with `data` after a
  block scalar, slips past the check that it is encrypted.

## Scope

- The `secrets` Application retries with backoff like the other platform
  Applications.
- The rule for a change whose values need a new image is written where
  agents read it, and the change is shipped in the order the rule says.
- Each app that uses Valkey has its own ACL user and password, limited to
  its own key prefix. `default` is disabled.
- `make delete-cluster` also deletes the k3d storage directory, so `make
  setup-cluster` starts from empty volumes.
- `check-secrets` parses YAML with the `yaml` package.

## Constraints

- **Dev data is disposable.** Decided by the PO at iteration 6's
  refinement: tasks may wipe the k3d database, caches and volumes. Deleting
  the storage directory needs no confirmation prompt.
- The values-before-image rule is written in `CLAUDE.md` and the
  `implement-task` skill: ship the image first, the values that need it in
  a later PR. No check enforces it, since no script can tell that a value
  needs new code. Iteration 8's releases pin both together for staging.
- Valkey's passwords are SOPS-encrypted in the `secrets` Application, like
  the others.
- **A YAML parser.** Decided by the PO at refinement on 2026-12-06, as an
  approved new dependency: the `yaml` npm package in a new
  `scripts/package.json`, kept current by Renovate and installed by `make
  verify` and CI before the scripts' tests.

## Open questions

**None.**

## Acceptance criteria

- [ ] `check-secrets.test.mjs` cases with a flow-style and a quoted-key
      unencrypted Secret fail today and pass after.
      `node --test scripts/check-secrets.test.mjs`
- [ ] A scripts test checks that each app's Valkey user in the ACL and
      the user in its values agree, and that no two apps share a user or a
      key prefix. `node --test scripts/*.test.mjs`
- [ ] On k3d, after `make delete-cluster` and `make setup-cluster`, the
      storage directory starts empty and every Application is Synced and
      Healthy, and the osaan-ui session keys cannot be read with the admin
      backend's Valkey user
- [ ] `make verify` passes, and `make cluster-verify` passes the smoke and
      both e2e workflows
