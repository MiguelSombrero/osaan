# Task 17: Keycloak is sized for one dev instance

- **Status:** done
- **Iteration:** [1](../iteration-1.md)
- **Covers:** DW-7
- **PR:** https://github.com/MiguelSombrero/osaan/pull/34

## Why

The Keycloak operator gives the single dev instance its defaults: a
1700 Mi memory request, a 2 Gi limit and the clustered Infinispan cache
(`KC_CACHE=ispn`, JGroups bound to the pod IP). The pod uses about 670 Mi,
yet the request alone reserves most of a node's schedulable memory, and the
clustered cache does work no single instance needs.

## Scope

- Keycloak uses the local cache.
- Its memory request and limit, and its heap, are set from what it uses.
- Sign-in to both UIs, the realm import and the e2e tests work as before.

## Constraints

- Set through the `Keycloak` resource in
  `manifests/platform/keycloak/keycloak.yaml`. The Keycloak upgrade stays
  in [iteration 4](../iteration-4.md) item 7.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=scripts` tests that the `Keycloak` resource
      sets the local cache and memory request and limit.
- [x] With ArgoCD pointed at the branch, the Keycloak pod runs with
      `KC_CACHE=local` and the new resources, `make cluster-verify` passes,
      and its memory is recorded in the PR before and after.
