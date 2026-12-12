# Task 08: Reset private UI state when the session changes

- **Status:** dropped
- **Iteration:** [12](../iteration-12.md)
- **Covers:** none

## Why

Project review S1. The root user UI query provider survives session
changes. Private queries use shared keys and mounted pages can retain
private selections after another tab signs out or changes account.

## Scope

- Scope private query data to its session identity and discard private
  cache entries and page-local state when the identity changes.
- Keep requests from the old session from repopulating the new state.

## Constraints

- **Dropped.** Only another tab's sign-out or account change leaves this tab's
  cache in memory, and it shows only what the screen showed before.
  Every request the tab then makes is authorized as the current session,
  so no data crosses accounts on the server. The next request or a
  reload replaces the view.
  The PO approved the review's verdicts on 2026-12-12: "Approve all".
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
