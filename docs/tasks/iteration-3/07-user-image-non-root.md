# Task 07: Enforce non-root execution for the User UI

- **Status:** needs-refinement
- **Iteration:** [3](../iteration-3.md)
- **Covers:** DW-5

## Why

The Dockerfile already ends with `USER nextjs` and gives the account UID
1001. The shared `osaan-ui` chart supports pod and container
`securityContext` values from
[iteration 2 task 07](../iteration-2/07-admin-images-non-root.md), but
the User UI values do not enable them. A future image could run as root
without a chart regression test noticing.

## Scope

- Make the existing runtime UID and GID explicit and consistent between
  the image and the User UI pod. Ensure the account can read the app and
  write the Next.js runtime cache where needed.
- Apply the same non-root, no-privilege-escalation and capability-drop
  settings that the admin apps use. Keep the existing port and health
  probes.

## Constraints

- Reuse the shared chart and extend its image and security-context
  verification. The Node major upgrade is in
  [iteration 5](../iteration-5.md).
- Run after [task 01](01-user-e2e.md) so the hardened pod is verified
  against the expanded User UI workflow.

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` checks that the rendered User UI
      deployment enforces the image UID and GID, disallows privilege
      escalation and drops all capabilities
- [ ] `docker run --rm --entrypoint id <locally-built-image>` reports the
      same non-root UID and GID as the chart
- [ ] `make cluster-verify COMPONENTS=osaan-ui` passes with the hardened
      pod, including its health probes and signed-in pages
