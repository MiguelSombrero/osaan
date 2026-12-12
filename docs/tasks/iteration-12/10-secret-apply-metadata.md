# Task 10: Keep secret values out of Kubernetes apply metadata

- **Status:** dropped
- **Iteration:** [12](../iteration-12.md)
- **Covers:** none

## Why

Project review S3. Client-side apply can store a second copy of secret
values in the last-applied annotation. The staging realm Secret and
bootstrap's age key and Docker Hub credentials use apply paths where
that copy can persist.

## Scope

- Use apply paths that keep secret values out of annotations.
- Reconcile older resources so existing copies are removed. Check
  that Secret consumers can still read the expected data and rotations work.

## Constraints

- **Dropped.** The last-applied annotation is part of the same Secret object.
  Whoever can read it can read the data beside it, and both are stored
  and encrypted together, so it is no second copy anyone else can reach.
  A rotation through the same apply replaces both.
  The PO approved the review's verdicts on 2026-12-12: "Approve all".
- Keep SOPS and age for checked-in secrets. Use dummy secrets in test
  fixtures and keep values out of verification output.

## Open questions

**None.**

## Acceptance criteria

- [ ] A bootstrap fixture checks the resulting apply operations with
      dummy secret data. Run `node --test scripts/setup-cluster.test.mjs`.
- [ ] On a disposable Kubernetes target, apply and rotate a dummy
      Secret and reconcile a fixture with old apply metadata. Verify
      data reaches the consumer and the duplicate annotation is absent.
