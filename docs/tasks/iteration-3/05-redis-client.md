# Task 05: One Valkey client in the User UI

- **Status:** needs-refinement
- **Iteration:** [3](../iteration-3.md)
- **Covers:** DW-3

## Why

The lockfile has `redis` 4.7.1 and `@upstash/redis` 1.35.7.
`src/lib/redis.ts` is the sole client implementation. It imports
`redis` and connects over TCP using the host, port and password configured
for Valkey. The app has no import or configuration for the Upstash REST
client. The admin backend already uses the same Valkey deployment from
`redis` 6. The registry listed `redis` 6.4.0 at refinement.

## Scope

- Remove the unused Upstash dependency and upgrade `redis` from 4 to 6.
  Preserve the configured Valkey connection and existing session storage
  behavior while NextAuth is still in place.
- Exercise session reads, writes with expiry and deletion against Valkey,
  and check that disabling Redis leaves the local mode usable.

## Constraints

- Use `redis` 6 as the sole client, matching the admin backend. Decided
  by the PO at refinement.
- Follow [upgrade-component](../../../.claude/skills/upgrade-component/SKILL.md)
  and verify the app at each major version crossed.
- Run after [task 01](01-user-e2e.md) and before
  [task 03](03-authentication.md). Reuse the repository's Valkey image for
  the storage regression tests.

## Open questions

**None.**

## Acceptance criteria

- [ ] `npm ls --depth=0 redis @upstash/redis iovalkey` in `ui/osaan-ui`
      lists only `redis` 6
- [ ] `make verify COMPONENTS=osaan-ui` tests session round-trip, expiry,
      deletion and the Redis-disabled mode. The Valkey behavior tests pass
      before the upgrade and after each major version change
- [ ] `make cluster-verify COMPONENTS=osaan-ui` passes with the existing
      Keycloak and Valkey configuration
