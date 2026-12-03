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
- Better Auth's rate limit is enabled again with its default limits
  (3 sign-in requests per 10 seconds per address) and counts per client
  address.
- The e2e suite stays under that limit: the runner is one address, so the
  suite signs in once per user and reuses the session wherever a test does
  not exercise the sign-in itself.

## Constraints

- Runs after [task 05](05-istio.md), which replaces the ingress gateway.
- The forwarded address is trusted only from the mesh, never from a
  request header a client can set.
- **Limits:** Better Auth's defaults, with the e2e suite adapted to them
  rather than a looser rule for sign-in. Decided by the PO at refinement.
- **Verification:** Docker's NAT makes every request from the host reach
  the gateway from one address, so the real client address cannot be seen
  in k3d. The gateway is checked with distinct `X-Forwarded-For` values
  instead: two clients get separate limits, and a value the client sets
  itself is ignored. Decided by the PO at refinement.

## Open questions

**None.**

## Acceptance criteria

- [ ] A Vitest test asserts the rate limit is enabled and reads the client
      address from the forwarded header: `npm test` in `ui/osaan-ui`
- [ ] A Testkube or Playwright check through the gateway shows that
      requests with different `X-Forwarded-For` values have separate sign-in
      limits and that a client-supplied value is not trusted:
      `make cluster-verify COMPONENTS=osaan-ui`
- [ ] The User UI e2e workflow passes with the default rate limit on:
      `make cluster-verify COMPONENTS=osaan-ui`
