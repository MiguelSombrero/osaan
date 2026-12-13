# Task 20: Provision staging image pull credentials

- **Status:** in-progress
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-7

## Why

Project review S14. Cluster bootstrap configures Docker Hub pull
credentials for dev and Testkube. Staging pulls anonymously on a cold
node even when the operator supplied credentials.

## Scope

- Provision the namespaced pull credentials for staging at bootstrap or
  reconciliation, and attach them to the service accounts staging uses.
- Check fresh bootstrap and reconfiguration of an existing cluster.

## Constraints

- Kept as written. The PO approved the review's verdicts on 2026-12-12: "Approve all". Docker Hub limits anonymous pulls to 10 an
  hour per address, and staging's release can pin digests dev no longer
  runs, so a cold node pulls them.
- `osaan-staging` does not exist at bootstrap today (ArgoCD creates it),
  so bootstrap creates it, or the secret reaches it another way that
  works on a fresh cluster.
- Keep credentials out of Git and command output.
- Keep local operation without supplied Docker Hub credentials possible.

## Open questions

**None.**

## Acceptance criteria

- [ ] With dummy credentials, a bootstrap test proves they are
      configured in staging, including when its namespace is new.
      Without credentials, bootstrap still proceeds. Run
      `node --test scripts/setup-cluster.test.mjs`.
- [ ] On a disposable cluster, a staging workload uses the configured
      pull secret after a fresh bootstrap or credential update.
- [ ] `make verify` is green.
