# Task 12: The real client address behind the ingress, and Better Auth's rate limit back on

- **Status:** needs-refinement
- **Iteration:** [4](../iteration-4.md)
- **Covers:** none

## Why

[Iteration 3 task 03](../iteration-3/03-authentication.md) turned Better
Auth's rate limit off (`rateLimit: { enabled: false }` in
`ui/osaan-ui/src/lib/auth/options.ts`). Behind the ingress every request
reaches the User UI from the same address, so the limit of 3 sign-ins per
10 seconds counted all users together and tripped the e2e suite. Keycloak
guards the credentials meanwhile, but the app has no limit of its own on
its sign-in and session routes. The PO asked to note it for iteration 4
during iteration 3.

## Scope

- The User UI sees the client's real address on requests that come through
  the Istio gateway, and only trusts the forwarding header from the
  gateway.
- Better Auth's rate limit is enabled again and counts per client address.
- The e2e suite signs in as several users in a row without hitting the
  limit.

## Constraints

- Runs after [task 05](05-istio.md), which replaces the ingress gateway.
- The forwarded address is trusted only from the mesh, never from a
  request header a client can set.

## Open questions

- Does the PO want Better Auth's default limits, or a stricter limit on
  `/sign-in/*` only?

## Acceptance criteria

- [ ] A Vitest test asserts the rate limit is enabled and reads the client
      address from the forwarded header: `npm test` in `ui/osaan-ui`
- [ ] A request through the gateway reaches the User UI with the client's
      address, not the gateway's: checked on the cluster
- [ ] `make cluster-verify COMPONENTS=osaan-ui` passes the User UI e2e
      workflow with the rate limit on
