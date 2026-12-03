# Task 09: Testkube 2.16, with triggers that fire and failures you can see

- **Status:** needs-refinement
- **Iteration:** [4](../iteration-4.md)
- **Covers:** DW-4, DW-6

## Why

Testkube runs 2.9.5; 2.16.0 was the latest at refinement. On 2.9.5 the
TestTriggers that use `resourceSelector.nameRegex` are matched against the
trigger's own namespace, so the four that should run dev's workflows on an
image update never match (see [common failures](../../common-failures.md));
only the admin e2e trigger, which uses `namespaceRegex`, works. When a
workflow fails nobody is told, and its Playwright report can only be dug
out of MinIO by hand; both are old TODOs
([iteration 0 task 06](../iteration-0/06-todos-and-docs.md)). Testkube's
MinIO runs the `pgsty/minio` fork because `minio/minio` left Docker Hub,
to be revisited with this upgrade. `make cluster-verify` disables the
triggers during its own runs
([iteration 1 task 13](../iteration-1/13-e2e-pod-size.md)).

## Scope

- Testkube 2.9 → 2.16 with the `upgrade-component` skill.
- An image update of a deployment in `osaan-dev`, `keycloak` or
  `istio-system` runs the workflows its trigger names, and the
  common-failures row goes.
- `make cluster-status` lists each workflow's latest execution and fails
  when one failed, naming it and the command that opens its report.
- A make target (`make test-report WORKFLOW=<name>`) downloads the latest
  execution's Playwright report and opens it with
  `npx playwright show-report`.
- Testkube's object storage on a maintained image, or without MinIO if
  2.16 allows.

## Constraints

- **Failures and reports:** reported by `make cluster-status`, opened by
  a make target. Decided by the PO at refinement.
- Runs after [task 03](03-bootstrap-only.md); Testkube is installed by
  ArgoCD then.
- A new third-party image is asked of the PO first.

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` checks every TestTrigger's selector
      in the form 2.16 matches, and tests `cluster-status.mjs`'s report of
      a failed execution against sample output
- [ ] On the branch, an image update of an `osaan-dev` deployment starts
      `osaan-ui-e2e`, and the Testkube API logs the match
- [ ] After a deliberately failing run, `make cluster-status` fails and
      names it, and `make test-report WORKFLOW=<name>` opens its report
- [ ] `make cluster-verify` passes the smoke and both e2e workflows on 2.16
