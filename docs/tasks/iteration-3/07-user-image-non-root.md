# Task 07: Enforce non-root execution and protect UI image build contexts

- **Status:** done
- **Iteration:** [3](../iteration-3.md)
- **Covers:** DW-5
- **PR:** [#57](https://github.com/MiguelSombrero/osaan/pull/57)

## Why

The Dockerfile already ends with `USER nextjs` and gives the account UID
1001. The shared `osaan-ui` chart supports pod and container
`securityContext` values from
[iteration 2 task 07](../iteration-2/07-admin-images-non-root.md), but
the User UI values do not enable them. A future image could run as root
without a chart regression test noticing.

The [iteration 2 close-out](../iteration-2.md#closing-notes) also
identified a Docker build-context issue. Each UI Dockerfile copies its
local build context after installing dependencies in the image.
The User UI already excludes host `node_modules` in `.dockerignore`.
The admin frontend and backend each have a separate build context where
host dependencies can overwrite files installed in the image.

## Scope

- Make the existing runtime UID and GID explicit and consistent between
  the image and the User UI pod. Ensure the account can read the app and
  write the Next.js runtime cache where needed.
- Apply the same non-root, no-privilege-escalation and capability-drop
  settings that the admin apps use. Keep the existing port and health
  probes.
- Add a `.dockerignore` to each admin build context and verify that it
  excludes host `node_modules`, along with the existing User UI rule.

## Constraints

- Reuse the shared chart and extend its image and security-context
  verification. The Node major upgrade is in
  [iteration 5](../iteration-5.md).
- Run after [task 01](01-user-e2e.md) so the hardened pod is verified
  against the expanded User UI workflow.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=scripts` checks that the rendered User UI
      deployment enforces the image UID and GID, disallows privilege
      escalation and drops all capabilities
- [x] `make verify COMPONENTS=scripts` checks the three UI Docker build
      contexts for exclusion of host `node_modules`
- [x] `docker run --rm --entrypoint id <locally-built-image>` reports the
      same non-root UID and GID as the chart
- [x] `make cluster-verify COMPONENTS=osaan-ui,osaan-admin-ui,osaan-admin-backend`
      passes with all three images built from the branch and the User UI
      running as non-root
