# Task 15: Subscriptions refer to catalog skills, and follow deletions and identity changes

- **Status:** done
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-2

## Why

**Subscriptions are free text.**
`competence-matching-service`'s `V1__create_subscriptions.sql` stores
`skill TEXT`, and `CreateSubscriptionRequest.java:10-12` only checks
`@NotBlank`. The e2e suite even relies on that ("a skill is free text",
`e2e/tests/osaan-ui.spec.ts:39`). A subscription to "pyhton" is accepted
and silently never matches.

**Deleted skills leave subscriptions behind.** competence-matching-service
binds only the competence event (`application.yaml:12`) and ignores
`SkillDeletedEvent`. A deleted skill's subscriptions stay, and they fire
again if a skill of that name is created later.

**Identity is a snapshot.**
- `SubscriptionController.java:63` copies the email claim into the
  subscription when it is created.
- competence-profile-service creates the employee row from token claims
  once (`CompetenceIntegration.java:60-73`), and employee-service has no
  update endpoint.
- So when a user's name or email changes in Keycloak, search results, the
  event and the notification recipient keep the old values.

## Scope

- A subscription refers to a catalog skill by id. Creating one with an
  unknown skill answers 400 (or 404, per [task 10](10-error-statuses.md)'s
  contract). Matching compares the competence event's skill id
  ([task 11](11-competence-notifications.md)). The subscription pages
  choose a skill from the catalog, as the competence pages do, and show its
  current name.
- competence-matching-service consumes `SkillDeletedEvent` and deletes that
  skill's subscriptions, idempotently, with a DLQ like its other consumers.
- Notifications go to the subscriber's current email. The employee's name
  and email in employee-service are refreshed from the token whenever they
  change. The subscription pages and the e2e suite follow the change.

## Constraints

- **No data migration.** Decided by the PO at refinement: "Since we are in
  development, we may clear the DB and cache every time our task needs. So
  we don't have to migrate data yet, just clear the old data or the whole
  volumes. Seeded data is seeded anyway again so we lost nothing
  important." Following the PO's review comment on the pull request, the
  schema change is made in competence-matching-service's `V1` migration
  ([task 02](02-flyway.md)) itself, which creates `subscriptions` with
  `skill_id`, with no `ALTER` or `DROP`. A database that already applied
  the old `V1` has the wrong checksum and shape: its competence-matching
  tables and `flyway_competence_matching_service` are dropped, and the
  service recreates them.
- Matching does not call skill-catalog on each event: the event carries the
  skill id. Checking a skill when a subscription is created is one
  synchronous call, with [task 16](16-bounded-calls.md)'s timeouts once
  that lands.
- Follows [task 11](11-competence-notifications.md), which defines the
  event.

## Open questions

**None.**

## Acceptance criteria

- [x] `./mvnw -pl competence-matching-service -am verify` in `microservices`:
      creating a subscription for an
      unknown skill id is refused; a `SkillDeletedEvent` removes that
      skill's subscriptions, and handling it twice is harmless; a
      notification goes to the subscriber's current email. They fail today
- [x] A consumer IT handles osaan-core's `SkillDeletedEvent` example message.
      `(cd microservices && ./mvnw verify)`
- [x] An employee-service test: a request whose token carries a changed
      email updates the stored email. It fails today. Same command
- [x] `make cluster-verify` passes the osaan-ui e2e workflow, with the
      subscription test choosing a catalog skill instead of free text
