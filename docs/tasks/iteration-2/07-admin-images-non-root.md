# Task 07: Admin UI images run as non-root

- **Status:** done
- **Iteration:** [2](../iteration-2.md)
- **Covers:** DW-6
- **PR:** [#47](https://github.com/MiguelSombrero/osaan/pull/47)

## Why

Both admin UI images run as root. The backend image is `node:24-alpine`
with the source copied in and no `USER`. The frontend image serves the
build from `nginx:alpine`, a tag that is not pinned, listening on port 80
as root, and its entrypoint prints the rendered nginx config on every
start. The pods have no `securityContext` (checked in k3d on 2026-11-29).
[Iteration 1 task 03](../iteration-1/03-container-images.md) made the
service images non-root. Both UIs share the `charts/osaan-ui` chart.

## Scope

- The backend image runs as the `node` user that the Node image ships.
- The frontend image runs nginx unprivileged on port 8080, from the
  official nginx image at a pinned version, with the chart's service,
  probes and config following the new port.
- The `osaan-ui` chart takes a per-app pod and container `securityContext`:
  non-root, no privilege escalation, all capabilities dropped. The admin
  apps set it; osaan-ui's values do not change.
- CI (`Build & Publish`) and `make cluster-verify` build the images as
  before.

## Constraints

- No new third-party image: the frontend stays on the official `nginx`
  image, configured to run unprivileged. Decided by the PO at refinement.
- osaan-ui's image follows in [iteration 3](../iteration-3.md) task 7.
- May run beside tasks 02–05; it touches only the Dockerfiles, the nginx
  files and the chart.

## Open questions

**None.**

## Acceptance criteria

- [x] `docker run --rm --entrypoint id` on each locally built admin image
      prints a non-zero uid
- [x] A `node --test` test in `scripts/` renders the `osaan-ui` chart with
      each admin app's values and fails unless the pod runs as non-root
      with all capabilities dropped
- [x] `make cluster-verify COMPONENTS=osaan-admin-ui,osaan-admin-backend`
      passes, the `cluster-smoke` and admin e2e workflows included
- [x] No Dockerfile under `ui/osaan-admin-ui/` uses an unpinned base image
      tag
