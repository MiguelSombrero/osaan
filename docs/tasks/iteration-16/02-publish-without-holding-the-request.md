# Task 02: A slow broker does not hold up saving skills

- **Status:** needs-refinement
- **Iteration:** [16](../iteration-16.md)
- **Covers:** DW-1

## Why

Saving skills publishes one `CompetenceRatedEvent` for each rating that
changed. `OwnProfileService` publishes them one after another, and
`CompetenceEventProducer` waits up to 10 s for RabbitMQ to confirm each before
the next is sent, all inside the user's request.

With a healthy broker each wait is short. When RabbitMQ accepts messages but
does not confirm them, 20 changed skills can hold the request for 200 s.
osaan-ui gives up after 5 s, so the user is told that the save failed although
the ratings are stored. Saving again finds nothing changed.

## Scope

- A save answers within osaan-ui's 5 s however many ratings changed and however
  slow the broker is, once the ratings are stored.
- An event the broker did not confirm is still logged as lost, naming the
  employee and the skill.
- The log line no longer writes the whole event, which holds the person's name,
  email and all their skills.

Not in this task: an outbox, and the catalog's `SkillDeletedEvent`, which is
one event for each request.

## Constraints

- **Best effort after the save, with confirms and no outbox** (PO,
  [iteration 6 task 11](../iteration-6/11-competence-notifications.md)). This
  task changes how the confirms are awaited, not whether.
- The events of one save keep their order: each lists the skills as they are
  after its own change and the ones before it.
- Follows [task 04](04-rating-changes-that-overlap.md), which changes the same
  methods.

## Open questions

- Does the request wait for the confirms at all? Either send every event and
  then wait for all of them under one limit of about 2 s, or answer at once and
  log a missing confirm when it is noticed. Suggested: the first, as it stays
  simple and a lost event is still logged within the request's trace.

## Acceptance criteria

- [ ] A test with a broker that never confirms shows that saving 20 changed
      skills succeeds within the agreed time and logs each lost event, with
      `./mvnw test` in `microservices`. It fails today.
- [ ] A test shows that the log line of a lost event holds no name or email,
      with `./mvnw test` in `microservices`. It fails today.
- [ ] The existing tests of the events' content and order pass, with
      `./mvnw verify` in `microservices`.
- [ ] `make verify` is green.
