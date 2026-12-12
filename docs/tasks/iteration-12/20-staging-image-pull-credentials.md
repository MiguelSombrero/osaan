# Task 20: Provision staging image pull credentials

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-8

## Why

Project review S14. Cluster bootstrap configures Docker Hub pull
credentials for dev and Testkube. Staging pulls anonymously on a cold
node even when the operator supplied credentials.

## Scope

- Provision the namespaced pull credentials for staging at bootstrap or
  reconciliation, and attach them to the service accounts staging uses.
- Check fresh bootstrap and reconfiguration of an existing cluster.

## Constraints

- Reuse the apply path from [task 10](10-secret-apply-metadata.md).
  Keep credentials out of Git and command output.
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
