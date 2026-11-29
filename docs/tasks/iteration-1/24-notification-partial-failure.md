# Task 24: One failing email does not repeat or block the others

- **Status:** needs-refinement
- **Iteration:** [1](../iteration-1.md)
- **Covers:** DW-4

## Why

competence-matching-service handles a `SkillCreatedEvent` by emailing each
matching subscriber in one loop. When one send fails, the whole message
fails: the consumer retries it, three attempts by default, and then moves
it to the dead-letter queue. Subscribers earlier in the loop get the same
email on every attempt, and subscribers after the failing one never get
it. Found while writing [task 05](05-competence-services-tests.md)'s
consumer tests.

## Scope

- A failed send to one subscriber neither repeats the emails already sent
  nor stops the emails to the others.
- A send that keeps failing is still visible afterwards, as a dead letter
  or in another way the PO chooses.

## Constraints

**None.**

## Open questions

- How should a failed recipient be kept: one message per recipient on a
  queue of its own, or a log entry with the event continuing?

## Acceptance criteria

- [ ] With one failing recipient among several, each other subscriber gets
      exactly one email, shown by a test run by
      `make verify COMPONENTS=competence-matching-service`
- [ ] The failed send is visible in the way refinement decides
