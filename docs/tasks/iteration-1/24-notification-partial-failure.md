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

- **One message per recipient.** The `SkillCreatedEvent` consumer only
  finds the matching subscriptions and publishes one notification message
  per recipient to a queue of its own, with its own retries and dead-letter
  queue. A send that keeps failing ends in that dead-letter queue, holding
  the recipient and the event. Decided by the PO at refinement.
- **One email per address.** Matches are deduplicated by email address
  before they are queued, so a manager whose several subscriptions match
  gets one email. Decided by the PO at refinement.
- Delivery is at-least-once: if the broker fails part way through the
  fan-out, the event is retried and an email may repeat. A failure to send
  never repeats one.
- A failure before the fan-out (reading subscriptions) still retries the
  event and dead-letters it, as today.

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=competence-matching-service` runs an
      integration test against a real RabbitMQ showing that, with one
      failing recipient among several, each other subscriber gets exactly
      one email, and an address with two matching subscriptions gets one
- [ ] In the same test, the failing recipient's message ends in the
      notification dead-letter queue with its address and the event, and
      no other recipient's message does
