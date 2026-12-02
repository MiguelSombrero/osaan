# Task 03: Maintained Keycloak authentication in the User UI

- **Status:** in-progress
- **Iteration:** [3](../iteration-3.md)
- **Covers:** DW-3
- **PR:** [#61](https://github.com/MiguelSombrero/osaan/pull/61)

## Why

The User UI uses NextAuth 4.24.13, with Keycloak as the identity provider.
The browser session and upstream access token come from separate helpers.
In k3d, provider tokens live in Valkey under a key shared by all logins
for the same Keycloak subject. Local sign-in can fall back to a chunked
encrypted cookie. The app stores refresh tokens but has no refresh logic,
and the browser session payload includes the provider ID token.
[Auth.js lists NextAuth 4 in maintenance and NextAuth 5 in beta](https://authjs.dev/getting-started/integrations).
The Better Auth stable tag was 1.7.29 at refinement. Its
[Generic OAuth plugin](https://better-auth.com/docs/plugins/generic-oauth)
supports Keycloak, and its
[session docs](https://better-auth.com/docs/concepts/session-management)
describe Valkey-compatible secondary storage and server-side account storage.

## Scope

- Replace NextAuth with Better Auth. Preserve Keycloak identity and realm
  roles, signed-in navigation, and bearer authentication from the Next.js
  backend to the services. Keep provider tokens out of browser-readable
  responses.
- Provision the auth schema in the existing PostgreSQL instance for both
  local and k3d deployments. Provide the migration and connection settings
  needed on a clean install and when upgrading an existing deployment.
- Keep the documented sign-in-disabled local mode and check real sign-in
  in both the local and k3d configurations. Update the realm callback and
  logout configuration if the chosen integration changes those paths.
- Cover application sign-out, Keycloak sign-out and expired or unavailable
  sessions. Refresh expired provider access tokens server-side while the
  app session is valid. Distinguish a rejected refresh grant from a
  temporary infrastructure failure.
- Document the rollout and storage provisioning for Compose and k3d.

## Constraints

- Use stable Better Auth with Keycloak and keep the Next.js
  backend-for-frontend. Store shared sessions in the existing Valkey
  deployment through the client from [task 05](05-redis-client.md), and
  accounts and provider tokens in a dedicated schema in the existing
  PostgreSQL instance. Decided by the PO at refinement.
- Active NextAuth users may need one fresh sign-in after rollout.
  Refresh provider access tokens during valid app sessions and prompt
  for sign-in when Keycloak rejects the refresh grant. Decided by the PO
  at refinement.
- Run after [task 02](02-next-16.md). Cluster CA distribution and the TLS
  settings that depend on it are in [iteration 4](../iteration-4.md).

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=osaan-ui` runs automated tests of Keycloak
      callback and logout behavior, user and manager role mapping,
      server-side bearer forwarding and signed-out API responses
- [x] The auth tests cover successful refresh of an expired access token,
      a rejected refresh requiring sign-in, a temporary refresh failure,
      missing or unavailable sessions, token privacy and sign-in-disabled
      local mode
- [x] Provisioning the auth schema works on a fresh PostgreSQL instance and
      on an existing deployment with application data
- [ ] `make cluster-verify COMPONENTS=osaan-ui` passes after provisioning
      the branch's auth schema, with real Keycloak, Valkey and PostgreSQL,
      including sign-out and renewed access after signing in
