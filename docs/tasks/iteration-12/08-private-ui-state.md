# Task 08: Reset private UI state when the session changes

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-6

## Why

Project review S1. The root user UI query provider survives session
changes. Private queries use shared keys and mounted pages can retain
private selections after another tab signs out or changes account.

## Scope

- Scope private query data to its session identity and discard private
  cache entries and page-local state when the identity changes.
- Keep requests from the old session from repopulating the new state.

## Constraints

- Keep the existing server-side authorization checks and auth error contract.
- Include the profile route from [iteration 11](../iteration-11/09-profile.md)
  when it lands before this task.

## Open questions

**None.**

## Acceptance criteria

- [ ] A user UI test changes an active session while a private page is
      mounted and a fetch is in flight. Sign-out clears the private UI,
      the prior response cannot repopulate it, and a second account sees
      only its own data. Run `make verify COMPONENTS=osaan-ui`.
